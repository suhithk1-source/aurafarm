import { supabaseClient } from '../stats/supabase';
import type { Judgement, Judgements, Verdict } from './engine';

/**
 * Secondary validation for open questions: answers that aren't on a question's answer list go to
 * a checker (a Supabase Edge Function that applies deterministic rules, then the shared answer
 * database, then an AI judge). The checker never scores: it returns a verdict and the game decides.
 * Everything here fails soft: if the checker can't be reached, play continues on the answer lists.
 */
export interface CheckRequest {
  day: number;
  questionId: string;
  answer: string;
  /** The game's comparison key for the answer (see HarvestEngine): the checker caches by it. */
  key: string;
  /** The name the game recognised, for answers it knows by name but can't yet rule on. */
  name?: string;
}

export interface CheckResponse {
  decision: 'accept' | 'reject' | 'uncertain';
  canonical?: string;
  explanation?: string;
  verify?: boolean;
}

export interface Validator {
  readonly name: string;
  /** Resolves true when the checker is reachable. */
  ready(): Promise<boolean>;
  check(req: CheckRequest): Promise<CheckResponse>;
  /** Decisions already on record for a day's questions (approved by review or by the checker). */
  judgements(day: number): Promise<Judgements>;
}

/** How long one check may take before the answer simply doesn't count. */
export const CHECK_TIMEOUT_MS = 6_000;

export const verdictOf = (r: CheckResponse | null): Verdict =>
  !r ? 'e' : r.decision === 'accept' ? 'a' : r.decision === 'reject' ? 'r' : 'u';

function timeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(new Error('timeout')), ms);
    p.then((v) => (clearTimeout(id), resolve(v)), (e) => (clearTimeout(id), reject(e)));
  });
}

/** Clean up what a checker returned: decisions are limited to three words, names to 80 characters. */
export function sanitize(raw: unknown): CheckResponse {
  const r = (raw ?? {}) as Record<string, unknown>;
  const decision = r.decision === 'accept' || r.decision === 'reject' ? r.decision : 'uncertain';
  const canonical = typeof r.canonical === 'string' ? r.canonical.replace(/[^\p{L}\p{N} '&.,!?:()-]/gu, '').trim().slice(0, 80) : undefined;
  return {
    decision,
    canonical: canonical || undefined,
    explanation: typeof r.explanation === 'string' ? r.explanation.slice(0, 300) : undefined,
    verify: r.verify === true,
  };
}

export function toJudgements(rows: unknown): Judgements {
  const out: Judgements = new Map();
  if (!Array.isArray(rows)) return out;
  for (const row of rows as Record<string, unknown>[]) {
    const q = String(row.question_id ?? '');
    const k = String(row.answer_key ?? '');
    const d = row.decision;
    if (!q || !k || (d !== 'accept' && d !== 'reject')) continue;
    const j: Judgement = { decision: d, canonical: typeof row.canonical === 'string' && row.canonical ? row.canonical : undefined };
    if (!out.has(q)) out.set(q, new Map());
    out.get(q)!.set(k, j);
  }
  return out;
}

interface SupabaseFns {
  functions: { invoke(name: string, o: { body?: unknown; method?: string }): Promise<{ data: unknown; error: unknown }> };
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: unknown }>;
  auth: { getSession(): Promise<{ data: { session: unknown | null } }>; signInAnonymously(): Promise<{ error: unknown }> };
}

class SupabaseValidator implements Validator {
  readonly name = 'supabase';
  private readyP: Promise<boolean> | null = null;
  constructor(private client: Promise<SupabaseFns>) {}

  private async signedIn() {
    const c = await this.client;
    const { data } = await c.auth.getSession();
    if (!data.session) await c.auth.signInAnonymously();
    return c;
  }

  ready() {
    this.readyP ??= timeout(
      (async () => {
        const c = await this.signedIn();
        const { data, error } = await c.functions.invoke('validate-answer', { body: { ping: true } });
        return !error && (data as { ok?: boolean } | null)?.ok === true;
      })(),
      4_000,
    ).catch(() => false);
    return this.readyP;
  }

  async check(req: CheckRequest): Promise<CheckResponse> {
    const c = await this.signedIn();
    const { data, error } = await timeout(c.functions.invoke('validate-answer', { body: req }), CHECK_TIMEOUT_MS);
    if (error) throw new Error('checker error');
    return sanitize(data);
  }

  async judgements(day: number): Promise<Judgements> {
    const c = await this.signedIn();
    const { data, error } = await timeout(Promise.resolve(c.rpc('answer_judgements', { p_day: day })), 5_000);
    if (error) throw new Error('judgements unavailable');
    return toJudgements(data);
  }
}

/**
 * A stand-in checker for tests and local play (?debug&validator=mock). Deterministic: accepts any
 * answer of real-looking words, rejects keyboard mash, after a short delay.
 */
export class MockValidator implements Validator {
  readonly name = 'mock';
  delay = 500;
  calls: CheckRequest[] = [];
  ready() {
    return Promise.resolve(true);
  }
  async check(req: CheckRequest): Promise<CheckResponse> {
    this.calls.push(req);
    await new Promise((r) => setTimeout(r, this.delay));
    const a = req.answer.toLowerCase().trim();
    const words = a.split(/\s+/);
    const mash = /(.)\1\1|[^aeiouy\s]{5,}|^(asdf|qwer|zxcv)/.test(a) || words.some((w) => !/[aeiouy]/.test(w));
    if (mash || a.length < 3) return { decision: 'reject', explanation: 'not a real answer' };
    if (/\bignore\b|\binstruction|\bsystem prompt/.test(a)) return { decision: 'reject', explanation: 'not an answer' };
    return { decision: 'accept', canonical: a.replace(/^./, (c) => c.toUpperCase()) };
  }
  judgements(): Promise<Judgements> {
    return Promise.resolve(new Map());
  }
}

let validatorP: Promise<Validator | null> | null = null;

/** The checker for this build, or null (no checking: unlisted answers are "not recognized"). */
export function answerValidator(): Promise<Validator | null> {
  validatorP ??= (async () => {
    const q = new URLSearchParams(location.search);
    if (q.has('debug') && q.get('validator') === 'mock') {
      const v = new MockValidator();
      (window as unknown as Record<string, unknown>).__afValidator = v;
      return v;
    }
    if (q.has('debug') && q.get('validator') === 'off') return null;
    // Off unless the build opts in (VITE_ANSWER_CHECKER=on): the AI checker has a running cost.
    if (import.meta.env.VITE_ANSWER_CHECKER !== 'on') return null;
    const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
    if (!url || !key) return null;
    const v = new SupabaseValidator(supabaseClient(url, key) as Promise<SupabaseFns>);
    return (await v.ready()) ? v : null;
  })().catch(() => null);
  return validatorP;
}
