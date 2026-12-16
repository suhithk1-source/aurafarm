// AuraFarm answer checker (Supabase Edge Function, Deno).
//
// The game sends answers that aren't on an open question's answer list. In order:
//   1. deterministic rules (well-formed request, today's question, gibberish and injection screens)
//   2. the shared answer database (answer_judgements), so each answer is judged once
//   3. an AI judge (Claude), whose verdict is stored for everyone and flagged for review when unsure
// It only ever returns a verdict; the game does the scoring. See docs/QUESTION_BANK.md.
//
// Secrets: ANTHROPIC_API_KEY (required for step 3), VALIDATOR_MODEL (optional).
// Deploy:  supabase functions deploy validate-answer --no-verify-jwt   (it checks the player itself)
import Anthropic from 'npm:@anthropic-ai/sdk@1.21.0';
import { zodOutputFormat } from 'npm:@anthropic-ai/sdk@1.21.0/helpers/zod';
import { createClient } from 'npm:@supabase/supabase-js@2.120.1';
import { z } from 'npm:zod@4.6.7';
import { cleanVerdict, parseBody, type QuestionRow, screen, subjectOf, SYSTEM_PROMPT, userMessage, type Verdict } from './core.ts';

const MODEL = Deno.env.get('VALIDATOR_MODEL') || 'claude-opus-5-5';
const apiKey = Deno.env.get('ANTHROPIC_API_KEY');
const anthropic = apiKey ? new Anthropic({ apiKey, maxRetries: 1, timeout: 12_000 }) : null;
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const JudgeSchema = z.object({
  decision: z.enum(['accept', 'reject', 'uncertain']),
  canonical: z.string(),
  explanation: z.string(),
  verify: z.boolean(),
});

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const unsure = (explanation: string): Verdict => ({ decision: 'uncertain', explanation });

async function judge(q: QuestionRow, subject: string): Promise<Verdict | null> {
  if (!anthropic) return null;
  try {
    const res = await anthropic.messages.parse({
      model: MODEL,
      max_tokens: 2_000,
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userMessage(q, subject) }],
      output_config: { effort: 'low', format: zodOutputFormat(JudgeSchema) },
    });
    if (res.stop_reason === 'refusal') return { decision: 'reject', explanation: 'Not an answer.', verify: true };
    if (!res.parsed_output) return null;
    return cleanVerdict(res.parsed_output);
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) console.warn('judge rate limited');
    else if (e instanceof Anthropic.APIError) console.error('judge API error', e.status, e.message);
    else console.error('judge failed', e);
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply({ error: 'method' }, 405);
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return reply({ error: 'bad request' }, 400);
  }
  // The game pings once per visit to learn whether checking is available.
  if ((raw as { ping?: unknown })?.ping === true) return reply({ ok: !!anthropic });

  // Players are anonymous Supabase users; the token identifies them for the rate limit only.
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '';
  const { data: auth } = await db.auth.getUser(token);
  if (!auth?.user) return reply({ error: 'sign in' }, 401);

  const body = parseBody(raw);
  if (!body) return reply({ error: 'bad request' }, 400);
  const subject = subjectOf(body);
  if (!subject) return reply(unsure('Could not check this answer.'));

  const { data: ctx, error } = await db.rpc('validator_context', {
    p_uid: auth.user.id,
    p_day: body.day,
    p_question: body.questionId,
    p_key: body.key,
  });
  if (error || !ctx) return reply(unsure('Checker unavailable.'));
  if (ctx.error === 'rate') return reply(unsure('Too many checks; slow down.'));
  if (ctx.error) return reply(unsure('Not one of today\'s questions.'));
  const q = ctx.question as QuestionRow;

  // Closed questions have complete lists: anything unlisted is simply wrong.
  if (q.mode === 'closed') return reply({ decision: 'reject', explanation: 'Not on the list.' });

  const screened = screen(subject);
  if (screened) return reply(screened);

  if (ctx.judgement) return reply(ctx.judgement as Verdict);

  const verdict = await judge(q, subject);
  if (!verdict) return reply(unsure('Checker unavailable.'));
  // Only the judged text and the verdict are stored: no player id, no timestamp per player.
  await db.rpc('validator_record', {
    p_question: q.id,
    p_key: body.key,
    p_subject: subject,
    p_decision: verdict.decision,
    p_canonical: verdict.canonical ?? null,
    p_explanation: verdict.explanation ?? null,
    p_verify: !!verdict.verify,
    p_model: MODEL,
  });
  return reply(verdict);
});
