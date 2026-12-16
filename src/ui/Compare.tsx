import { useEffect, useRef, useState } from 'react';
import { compare, type HarvestComparison } from '../stats/compute';
import { flushQueue, resendIfMissing, sentState, statsBackend } from '../stats/client';
import { harvestIdForDay } from '../stats/types';

/** How often to refresh while the results are on screen and the tab is visible. */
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
 * again, and when the browser comes back online. A failed refresh keeps the last good
 * numbers (marked stale) rather than showing nothing — and never invents any.
 */
export function useHarvestStats(day: number, myScore: number): StatsState {
  const [state, setState] = useState<StatsState>({ status: 'loading' });
  const last = useRef<HarvestComparison | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    let inFlight = false;
    const harvestId = harvestIdForDay(day);

    const load = async () => {
      if (inFlight) return;
      inFlight = true;
      try {
        const backend = await withTimeout(statsBackend(), TIMEOUT_MS);
        if (!backend) throw new Error('no statistics backend');
        await withTimeout(flushQueue(), TIMEOUT_MS).catch(() => undefined);
        let snap = await withTimeout(backend.fetch(harvestId), TIMEOUT_MS);
        // Sent earlier but no longer in the store (e.g. the day's results were reset): send it again.
        if (snap.mine === null && resendIfMissing(harvestId)) {
          await withTimeout(flushQueue(), TIMEOUT_MS).catch(() => undefined);
          snap = await withTimeout(backend.fetch(harvestId), TIMEOUT_MS);
        }
        if (!alive) return;
        last.current = compare(snap, myScore);
        setState({ status: 'ready', cmp: last.current, stale: false });
      } catch {
        if (!alive) return;
        setState(last.current ? { status: 'ready', cmp: last.current, stale: true } : { status: 'error' });
      } finally {
        inFlight = false;
      }
    };
    const schedule = () => {
      clearInterval(timer);
      if (document.visibilityState === 'visible') timer = window.setInterval(load, POLL_MS);
    };
    const onVisibility = () => {
      schedule();
      if (document.visibilityState === 'visible') void load();
    };
    const onOnline = () => void load();

    void load();
    schedule();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onOnline);
    return () => {
      alive = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onOnline);
    };
  }, [day, myScore]);

  return state;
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
        <p className="cmp-status">Harvest statistics temporarily unavailable.</p>
      </section>
    );
  }

  const { cmp, stale } = state;
  const first = cmp.first;
  const alone = cmp.others === 0 && !first;
  const max = Math.max(...cmp.bins.map((b) => b.share));
  // A light axis: one guide at a round percentage at or above the tallest bar.
  const top = Math.min(100, Math.max(10, Math.ceil((max * 100) / 10) * 10));
  const mine = cmp.bins[cmp.myLevel];
  const rare = !first && cmp.total >= FEW && mine.share <= 0.1 && cmp.myLevel > 0;
  const growNow = !grown.current;
  grown.current = true;
  const readOnly = sentState(harvestIdForDay(day)) === 'readonly';

  return (
    <section className="compare" aria-label="How your harvest compares">
      {first ? (
        <>
          <p className="cmp-headline">You’re the first farmer to finish today’s harvest!</p>
          <p className="cmp-sub">More results will appear as other farmers finish.</p>
        </>
      ) : alone ? (
        <>
          <p className="cmp-headline">No other harvests to compare with yet.</p>
          <p className="cmp-sub">Your harvest hasn’t reached today’s statistics yet. Results update as farmers finish.</p>
        </>
      ) : (
        <>
          <p className="cmp-headline">
            You outgrew <b>{cmp.percentileLabel}%</b> of today’s farmers.
          </p>
          <p className="cmp-sub">
            Based on {plural(cmp.total, 'completed harvest', 'completed harvests')}.
            {cmp.total < FEW && <> Results update as more farmers finish.</>}
          </p>
        </>
      )}

      <div className="cmp-card">
        <div className="cmp-head">
          <h3>Today’s Harvest</h3>
          <span className={`cmp-live${stale ? ' stale' : ''}`} title={stale ? 'Could not refresh; showing the last numbers' : undefined}>
            <i aria-hidden="true" />
            {stale ? 'Reconnecting…' : 'Live harvest statistics'}
          </span>
        </div>
        <div className="cmp-chart" ref={chartRef} onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}>
          <span className="cmp-grid" style={{ bottom: '100%' }} aria-hidden="true"><em>{top}%</em></span>
          <span className="cmp-grid" style={{ bottom: '50%' }} aria-hidden="true"><em>{top / 2}%</em></span>
          {cmp.bins.map((b, i) => {
            const isMine = i === cmp.myLevel;
            const h = b.count ? Math.max(4, (b.share * 100 * 100) / top) : 0;
            return (
              <div className="cmp-col" key={b.level}>
                <button
                  type="button"
                  className={`cmp-bar${isMine ? ' mine' : ''}${b.count ? '' : ' empty'}${active === i ? ' active' : ''}${growNow ? ' grow' : ''}`}
                  style={{ height: b.count ? `${h}%` : undefined, animationDelay: growNow ? `${i * 45}ms` : undefined }}
                  aria-label={`${b.name}, ${b.range}: ${b.pct}% of today’s farmers, ${plural(b.count, 'player', 'players')}${isMine ? ' (your rank)' : ''}`}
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
                    <span>{plural(b.count, 'player', 'players')}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className="cmp-axis" aria-hidden="true">
          {cmp.bins.map((b, i) => (
            <span key={b.level} className={i === cmp.myLevel ? 'mine' : undefined}>{b.label}</span>
          ))}
        </div>
      </div>

      <div className="cmp-row">
        <div><b>{cmp.myScore}</b><span>Your harvest</span></div>
        <div><b>{cmp.mean.toFixed(cmp.mean < 10 && cmp.mean % 1 ? 1 : 0)}</b><span>Daily average</span></div>
        <div><b>{mine.pct}%</b><span>Achieved your rank</span></div>
      </div>
      {rare && (
        <p className="cmp-rare">
          Only {mine.pct < 1 ? 'under 1' : mine.pct}% of today’s farmers reached {mine.name}.
        </p>
      )}
      {readOnly && <p className="cmp-note">Your harvest is compared here but can’t be added to the shared totals from this view.</p>}
    </section>
  );
}
