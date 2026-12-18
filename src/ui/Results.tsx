import { useEffect, useRef, useState } from 'react';
import { SEASONS, SEASON_LABEL } from '../config';
import type { HarvestEngine } from '../game/engine';
import type { World } from '../scene/World';
import type { InsetRefs } from '../App';
import { hms, RANK_QUIPS, useCountdown } from './util';
import { Compare, rankTitle, rankView, statusLine, type StatsState } from './Compare';
import { ordinal } from '../stats/compute';
import { renderShareImage, shareHarvest, shareText, type ShareOutcome } from './share';

export function Results(props: { refs: InsetRefs; day: number; engine: HarvestEngine; stats: StatsState; world: World; streak: number }) {
  const { engine, world } = props;
  const [toast, setToast] = useState<string | null>(null);
  const [preview, setPreview] = useState<Extract<ShareOutcome, { kind: 'preview' }> | null>(null);
  const closePreview = () => {
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
  };
  useEffect(() => {
    if (!preview) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && closePreview();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });
  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(preview!.text);
      setToast('Result copied');
    } catch {
      setToast('Copy not available here');
    }
  };
  const [busy, setBusy] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(() => window.innerWidth >= 820);
  const left = useCountdown();
  const stats = props.stats;
  const view = rankView(stats, engine.correct);
  const cmp = stats.status === 'ready' ? stats.cmp : null;
  const viewRef = useRef(view);
  viewRef.current = view;
  // What the share card shows; a change means the pre-rendered image is out of date.
  const cmpKey = `${rankTitle(view)}:${cmp ? `${cmp.total}:${cmp.final}:${cmp.percentileLabel}:${cmp.bins.map((b) => b.count).join(',')}` : stats.status}`;

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  // Render the share card in the background once the farm has settled (and again,
  // debounced, whenever the statistics change), so Share is instant and current.
  const imageRef = useRef<Promise<Blob> | null>(null);
  useEffect(() => {
    imageRef.current = null;
    const id = window.setTimeout(() => {
      const p = renderShareImage(world, engine, props.day, viewRef.current);
      imageRef.current = p;
      p.catch(() => imageRef.current === p && (imageRef.current = null));
    }, 1600);
    return () => clearTimeout(id);
  }, [world, engine, props.day, cmpKey]);

  const share = async () => {
    setBusy(true);
    try {
      imageRef.current ??= renderShareImage(world, engine, props.day, viewRef.current);
      const outcome = await shareHarvest(imageRef.current, shareText(engine, props.day, viewRef.current), props.day);
      if (outcome.kind === 'done') setToast(outcome.message);
      else setPreview(outcome);
    } catch {
      imageRef.current = null;
      setToast('Could not create the image');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <aside className={`results glass${sheetOpen ? '' : ' collapsed'}`} ref={props.refs.right} aria-label="Harvest results">
        <button className="sheet-handle" onClick={() => setSheetOpen((o) => !o)} aria-expanded={sheetOpen} aria-label={sheetOpen ? 'Collapse results' : 'Expand results'}>
          <span />
        </button>
        <h2 className="results-title">Harvest Complete</h2>
        <div className={`results-rank${view.kind === 'ranked' ? '' : ' muted'}`} aria-live="polite">{rankTitle(view)}</div>
        <div className="results-stats">
          <span><b>{engine.aura.toLocaleString()}</b> aura</span>
          <span className="sep" aria-hidden="true">·</span>
          <span><b>{engine.correct}</b> correct</span>
          {cmp && cmp.percentileLabel !== null && (
            <>
              <span className="sep" aria-hidden="true">·</span>
              <span><b>{ordinal(cmp.percentileLabel)}</b> percentile</span>
            </>
          )}
        </div>
        {cmp && cmp.others > 0 && (
          <p className={`results-status${cmp.final ? ' final' : ''}`}>{statusLine(cmp)}</p>
        )}
        <p className="results-quip">
          {view.kind === 'ranked'
            ? RANK_QUIPS[view.rank.level]
            : view.kind === 'pending'
              ? 'Your competitive rank is pending until another farmer finishes.'
              : view.kind === 'loading'
                ? 'Comparing your harvest with today’s farmers…'
                : 'Your rank appears once today’s statistics can be reached.'}
        </p>
        <Compare day={props.day} state={stats} />
        <div className="season-breakdown" role="table" aria-label="Correct answers by season">
          {engine.rounds.map((r, i) => (
            <div className={`sb sb-${SEASONS[i]}`} role="row" key={i}>
              <span role="cell" className="sb-name">{SEASON_LABEL[SEASONS[i]]}</span>
              <span role="cell" className="sb-num">{r.answers.length}</span>
            </div>
          ))}
        </div>
        <div className="review">
          {engine.rounds.map((r, i) => (
            <details key={i}>
              <summary>
                <span className={`dot dot-${SEASONS[i]}`} aria-hidden="true" />
                <span className="rv-season">{SEASON_LABEL[SEASONS[i]]}</span>
                <svg className="rv-chevron" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </summary>
              <p className="rv-prompt">{r.category.prompt}</p>
              {r.answers.length ? (
                <ul className="rv-answers">
                  {r.answers.map((a) => (
                    <li key={a.entityId}>
                      <span className="rv-answer">{a.name}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rv-empty">Nothing harvested this season.</p>
              )}
            </details>
          ))}
        </div>
        <div className="results-actions">
          <button className="btn btn-primary" onClick={share} disabled={busy}>
            {busy ? 'Preparing…' : 'Share Harvest'}
          </button>
          <button className="btn btn-ghost" onClick={() => world.resetView()}>
            Reset view
          </button>
        </div>
        <p className="results-hint">Drag to rotate · scroll or pinch to zoom</p>
        <p className="results-next">
          Next harvest in {hms(left)}
          {props.streak > 1 && <> · {props.streak}-day streak</>}
        </p>
      </aside>

      {preview && (
        <div className="modal-backdrop" onClick={closePreview}>
          <div className="modal share-modal" role="dialog" aria-label="Share your harvest" onClick={(e) => e.stopPropagation()}>
            <img src={preview.url} alt="Your harvest card" />
            <p className={`share-status${preview.copied === 'none' ? '' : ' ok'}`}>
              {preview.copied === 'both'
                ? 'Picture and result copied. Paste them anywhere.'
                : preview.copied === 'image'
                  ? 'Picture copied. Paste it anywhere.'
                  : 'Press and hold (or right-click) the picture to save or copy it.'}
            </p>
            <div className="share-actions">
              <a className="btn btn-primary" href={preview.url} download={preview.name}>Save image</a>
              <button className="btn btn-ghost" onClick={copyText}>Copy text only</button>
              <button className="btn btn-ghost" onClick={closePreview}>Close</button>
            </div>
          </div>
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
