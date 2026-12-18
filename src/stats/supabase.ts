import type { HarvestResult, StatsBackend, StatsSnapshot, SubmitOutcome } from './types';

/** The two calls this backend makes; satisfied by a supabase-js client. */
export interface SupabaseLike {
  auth: {
    getSession(): Promise<{ data: { session: unknown | null } }>;
    signInAnonymously(): Promise<{ error: { message: string } | null }>;
  };
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
}

/** A submission the server refused for good (it breaks a rule): don't retry it. */
export class RejectedError extends Error {}

/**
 * Statistics in a Supabase project (see supabase/migrations). Each browser signs in
 * anonymously, so the player id is a Supabase user id and nothing personal is stored.
 * Only the public anon key is used; every read and write goes through the
 * submit_harvest / harvest_stats functions, which validate and aggregate server-side.
 */
export class SupabaseBackend implements StatsBackend {
  readonly name = 'supabase';
  private signedIn: Promise<void> | null = null;
  constructor(private client: SupabaseLike) {}

  private session() {
    this.signedIn ??= (async () => {
      const { data } = await this.client.auth.getSession();
      if (data.session) return;
      const { error } = await this.client.auth.signInAnonymously();
      if (error) throw new Error(error.message);
    })().catch((e) => {
      this.signedIn = null;
      throw e;
    });
    return this.signedIn;
  }

  async submit(r: HarvestResult): Promise<SubmitOutcome> {
    await this.session();
    const { data, error } = await this.client.rpc('submit_harvest', { p_result: r });
    if (error) throw new Error(error.message);
    const out = data as { status?: string; error?: string };
    if (out?.status === 'stored' || out?.status === 'exists') return out.status;
    if (out?.status === 'rejected') throw new RejectedError(out.error ?? 'rejected');
    throw new Error(out?.error ?? 'submission failed');
  }

  async fetch(harvestId: string): Promise<StatsSnapshot> {
    await this.session();
    const { data, error } = await this.client.rpc('harvest_stats', { p_harvest_id: harvestId });
    if (error) throw new Error(error.message);
    const d = data as { score_counts?: Record<string, number>; mine?: number | null; final?: boolean; updated_at?: number };
    const scoreCounts: Record<number, number> = {};
    for (const [k, v] of Object.entries(d?.score_counts ?? {})) scoreCounts[Number(k)] = Number(v);
    return {
      harvestId,
      scoreCounts,
      mine: d?.mine ?? null,
      ...(typeof d?.final === 'boolean' ? { final: d.final } : {}),
      updatedAt: Number(d?.updated_at) || Date.now(),
    };
  }
}

let clientP: Promise<unknown> | null = null;

/** The shared supabase-js client (loaded only when a project is configured, so other builds don't ship it). */
export function supabaseClient(url: string, anonKey: string): Promise<unknown> {
  clientP ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(url, anonKey, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'aurafarm:v2:sb-auth' } }),
  );
  return clientP;
}

export async function createSupabaseBackend(url: string, anonKey: string): Promise<SupabaseBackend> {
  return new SupabaseBackend((await supabaseClient(url, anonKey)) as SupabaseLike);
}
