import { useEffect, useMemo, useRef, useState } from 'react';
import { RANKS, type Rank } from '../config';
import { dayStartsAt } from '../game/daily';
import { compare, ordinal, type HarvestComparison } from '../stats/compute';
import { flushQueue, resendIfMissing, sentState, statsBackend } from '../stats/client';
import { harvestIdForDay, type StatsSnapshot } from '../stats/types';

/** How often to refresh while the statistics are on screen and the tab is visible. */
export const POLL_MS = 45_000;
const TIMEOUT_MS = 10_000;
/** Below this many completed harvests the numbers move a lot; say so. */
const FEW = 10;

export type StatsState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; cmp: HarvestComparison; stale: boolean };

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

/**
 * Live statistics for one Daily Harvest (fixed by `day`, so they never roll over to
 * tomorrow's while the results are open). Sends any queued result first, then fetches;
 * refreshes every POLL_MS while the tab is visible, as soon as it becomes visible
 * again, and when the browser comes back online, until the harvest closes and the
 * rankings are final. A failed refresh keeps the last good numbers (marked stale)
 * rather than showing nothing — and never invents any. The comparison is recomputed
 * locally whenever `myScore` changes, without fetching again.
 */
export function useHarvestStats(day: number, myScore: number, enabled = true, refresh: unknown = null): StatsState {
  const [snap, setSnap] = useState<{ snap: StatsSnapshot; stale: boolean } | 'loading' | 'error'>('loading');
  const closesAt = useMemo(() => dayStartsAt(day + 1), [day]);
  const lastRef = useRef<StatsSnapshot | null>(null);
  // Re-render at closing time so the panel turns final even before the next refresh.
  const [, setTick] = useState(0);
  useEffect(() => {
    const ms = closesAt - Date.now();
    if (ms <= 0 || ms > 2 ** 31 - 1) return;
    const id = window.setTimeout(() => setTick((t) => t + 1), ms + 500);
    return () => clearTimeout(id);
  }, [closesAt]);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    let timer: number | undefined;
    let inFlight = false;
    const harvestId = harvestIdForDay(day);
    const settled = () => !!lastRef.current && (lastRef.current.final ?? Date.now() >= closesAt);

    const load = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const backend = await withTimeout(statsBackend(), TIMEOUT_MS);
        if (!backend) throw new Error('no statistics backend');
        await withTimeout(flushQueue(), TIMEOUT_MS).catch(() => undefined);
        let s = await withTimeout(backend.fetch(harvestId), TIMEOUT_MS);
        // Sent earlier but no longer in the store (e.g. the day's results were reset): send it again.
        if (s.mine === null && resendIfMissing(harvestId)) {
          await withTimeout(flushQueue(), TIMEOUT_MS).catch(() => undefined);
          s = await withTimeout(backend.fetch(harvestId), TIMEOUT_MS);
        }
        if (!alive) return;
        lastRef.current = s;
        setSnap({ snap: s, stale: false });
        // Final rankings don't change: stop refreshing.
        if (settled()) clearInterval(timer);
      } catch {
        if (!alive) return;
        setSnap(lastRef.current ? { snap: lastRef.current, stale: true } : 'error');
      } finally {
        inFlight = false;
      }
    };
    const schedule = () => {
      clearInterval(timer);
      if (document.visibilityState === 'visible' && !settled()) timer = window.setInterval(load, POLL_MS);
    };
    const onVisibility = () => {
      schedule();
      if (document.visibilityState === 'visible' && !settled()) void load();
    };
    const onOnline = () => !settled() && void load();

    if (!settled()) void load();
    schedule();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
    // `refresh` changing (e.g. the game just ended) fetches again at once.
  }, [day, enabled, closesAt, refresh]);

  return useMemo<StatsState>(() => {
    if (snap === 'loading' || snap === 'error') return { status: snap };
    return { status: 'ready', cmp: compare(snap.snap, myScore, closesAt), stale: snap.stale };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, myScore, closesAt, Date.now() >= closesAt]);
}

/** What the game can say about the player's rank right now. */
export type RankView =
  | { kind: 'ranked'; rank: Rank; cmp: HarvestComparison | null }
  | { kind: 'pending'; cmp: HarvestComparison }
  | { kind: 'loading' }
  | { kind: 'unavailable' };

/**
 * The player's rank from their percentile. Zero correct answers is Aura Bankruptcy whatever
 * anyone else scored; any other score needs at least one other finisher to compare with.
 */
export function rankView(state: StatsState, correct: number): RankView {
  if (correct <= 0) return { kind: 'ranked', rank: RANKS[0], cmp: state.status === 'ready' ? state.cmp : null };
  if (state.status === 'loading') return { kind: 'loading' };
  if (state.status === 'error') return { kind: 'unavailable' };
  const { cmp } = state;
  return cmp.level === null ? { kind: 'pending', cmp } : { kind: 'ranked', rank: RANKS[cmp.level], cmp };
}

/** The rank as a title: its name, or what stands in for it. */
export function rankTitle(view: RankView): string {
  switch (view.kind) {
    case 'ranked': return view.rank.name;
    case 'pending': return 'Rank pending';
    case 'loading': return 'Ranking…';
    default: return 'Rank unavailable';
  }
}

/** One line on how settled the rankings are: final, or provisional with the sample size so far. */
export function statusLine(cmp: HarvestComparison): string {
  const n = plural(cmp.total, 'farmer', 'farmers');
  return cmp.final ? `Final ranking · ${n}` : `Provisional · ${n} so far`;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** Percentile statement, "Today's Harvest" histogram and a short secondary row. */
export function Compare({ day, state }: { day: number; state: StatsState }) {
  const [active, setActive] = useState<number | null>(null);
  const grown = useRef(false);
  const chartRef = useRef<HTMLDivElement>(null);
  const pointer = useRef('mouse');

  // A tapped bar's tooltip sits at the top of the chart: bring the whole chart into view
  // if the panel is scrolled so that its top is hidden.
  useEffect(() => {
    if (active === null || pointer.current === 'mouse') return;
    const el = chartRef.current;
    const panel = el?.closest('.results');
    if (!el || !panel) return;
    const gap = el.getBoundingClientRect().top - 24 - panel.getBoundingClientRect().top;
    if (gap < 0) panel.scrollBy({ top: gap, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [active]);

  // Tap outside the chart closes a tooltip opened by tapping.
  useEffect(() => {
    if (active === null) return;
    const close = (e: PointerEvent) => {
      if (!chartRef.current?.contains(e.target as Node)) setActive(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [active]);

  if (state.status === 'loading') {
    return (
      <section className="compare" aria-busy="true">
        <p className="cmp-status">Gathering today’s harvests…</p>
      </section>
    );
  }
  if (state.status === 'error') {
    return (
      <section className="compare">
        <p className="cmp-status">Harvest statistics temporarily unavailable, so your rank can’t be worked out yet.</p>
      </section>
    );
  }

  const { cmp, stale } = state;
  const first = cmp.first;
  const compared = cmp.others > 0;
  const max = Math.max(...cmp.bins.map((b) => b.share));
  // A light axis: one guide at a round percentage at or above the tallest bar.
  const top = Math.min(100, Math.max(10, Math.ceil((max * 100) / 10) * 10));
  const myLevel = cmp.level;
  const mine = myLevel === null ? null : cmp.bins[myLevel];
  const rare = !!mine && compared && cmp.total >= FEW && mine.share <= 0.1 && mine.level >= RANKS.length - 2;
  const growNow = compared && !grown.current;
  if (compared) grown.current = true;
  const readOnly = sentState(harvestIdForDay(day)) === 'readonly';
  const next = cmp.nextAt !== null && myLevel !== null ? RANKS[myLevel + 1] : null;
  const closing = cmp.final
    ? 'Today’s harvest has closed, so these rankings are final.'
    : 'Rankings are provisional and update as more farmers finish, until the harvest closes at midnight New York time.';

  return (
    <section className="compare" aria-label="How your harvest compares">
      {first && cmp.pending ? (
        <>
          <p className="cmp-headline">You’re the first farmer to finish today’s harvest!</p>
          <p className="cmp-sub">Your competitive rank is pending until other farmers finish. Ranks compare your total correct answers with everyone who plays today.</p>
        </>
      ) : !compared ? (
        <>
          <p className="cmp-headline">No other harvests to compare with yet.</p>
          <p className="cmp-sub">
            {cmp.pending
              ? 'Your competitive rank is pending until other farmers finish.'
              : 'Zero correct answers is Aura Bankruptcy on any day.'}
            {!cmp.counted && <> Your harvest hasn’t reached today’s statistics yet.</>}
          </p>
        </>
      ) : (
        <>
          <p className="cmp-headline">
            You finished in the <b>{ordinal(cmp.percentileLabel ?? 0)}</b> percentile.
          </p>
          <p className="cmp-sub">
            Ranked against {plural(cmp.total, 'completed harvest', 'completed harvests')}, yours included. {closing}
            {!cmp.final && cmp.total < FEW && <> Small samples move a lot.</>}
          </p>
          {!cmp.final && next && cmp.nextAt !== null && (
            <p className="cmp-next">
              {plural(cmp.nextAt - cmp.myScore, 'more correct answer', 'more correct answers')} would reach {next.name} right now.
            </p>
          )}
        </>
      )}

      {compared && (
        <div className="cmp-card">
          <div className="cmp-head">
            <h3>Today’s Harvest</h3>
            <span className={`cmp-live${stale ? ' stale' : ''}${cmp.final ? ' final' : ''}`} title={stale ? 'Could not refresh; showing the last numbers' : undefined}>
              <i aria-hidden="true" />
              {stale ? 'Reconnecting…' : cmp.final ? 'Final rankings' : 'Live · provisional'}
            </span>
          </div>
          <div className="cmp-chart" ref={chartRef} onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}>
            <span className="cmp-grid" style={{ bottom: '100%' }} aria-hidden="true"><em>{top}%</em></span>
            <span className="cmp-grid" style={{ bottom: '50%' }} aria-hidden="true"><em>{top / 2}%</em></span>
            {cmp.bins.map((b, i) => {
              const isMine = i === myLevel;
              const h = b.count ? Math.max(4, (b.share * 100 * 100) / top) : 0;
              const scores = b.scores ? (b.scores[0] === b.scores[1] ? `${b.scores[0]} correct today` : `${b.scores[0]}–${b.scores[1]} correct today`) : 'No one today';
              return (
                <div className="cmp-col" key={b.level}>
                  <button
                    type="button"
                    className={`cmp-bar${isMine ? ' mine' : ''}${b.count ? '' : ' empty'}${active === i ? ' active' : ''}${growNow ? ' grow' : ''}`}
                    style={{ height: b.count ? `${h}%` : undefined, animationDelay: growNow ? `${i * 45}ms` : undefined }}
                    aria-label={`${b.name}, ${b.range}: ${b.pct}% of today’s farmers, ${plural(b.count, 'player', 'players')}, ${scores}${isMine ? ' (your rank)' : ''}`}
                    // Hover (mouse), keyboard focus and tap all open the same tooltip; a second
                    // tap on the same bar closes it. Touch's emulated hover/focus is ignored.
                    onPointerDown={(e) => (pointer.current = e.pointerType)}
                    onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
                    onFocus={(e) => e.currentTarget.matches(':focus-visible') && setActive(i)}
                    onBlur={() => setActive((a) => (a === i ? null : a))}
                    onClick={() => setActive((a) => (pointer.current === 'mouse' || a !== i ? i : null))}
                  >
                    {isMine && <span className="cmp-you">YOU</span>}
                  </button>
                  {active === i && (
                    <div className={`cmp-tip${i < 2 ? ' left' : i > 6 ? ' right' : ''}`} role="tooltip">
                      <strong>{b.name}</strong>
                      <span>{b.range}</span>
                      <span><b>{b.pct}%</b> of today’s farmers</span>
                      <span>{plural(b.count, 'player', 'players')} · {scores}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="cmp-axis" aria-hidden="true">
            {cmp.bins.map((b, i) => (
              <span key={b.level} className={i === myLevel ? 'mine' : undefined}>{b.label}</span>
            ))}
          </div>
          <p className="cmp-axis-note" aria-hidden="true">Percentile among today’s farmers · 0 = zero correct</p>
        </div>
      )}

      <div className="cmp-row">
        <div><b>{cmp.myScore}</b><span>Your harvest</span></div>
        <div><b>{cmp.mean.toFixed(cmp.mean < 10 && cmp.mean % 1 ? 1 : 0)}</b><span>Daily average</span></div>
        <div><b>{cmp.total.toLocaleString()}</b><span>{cmp.final ? 'Farmers ranked' : 'Farmers so far'}</span></div>
      </div>
      {rare && mine && (
        <p className="cmp-rare">
          Only {mine.pct < 1 ? 'under 1' : mine.pct}% of today’s farmers reached {mine.name}.
        </p>
      )}
      {readOnly && <p className="cmp-note">Your harvest is compared here but can’t be added to the shared totals from this view.</p>}
    </section>
  );
}
