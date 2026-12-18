import { useEffect, useRef, useState, type FormEvent } from 'react';
import { RANKS, SEASONS, SEASON_LABEL, SEASON_MS } from '../config';
import type { HarvestEngine, SubmitResult } from '../game/engine';
import type { InsetRefs, Phase } from '../App';
import { audio } from '../audio/audio';
import type { StatsState } from './Compare';

export interface Feedback {
  tone: 'good' | 'bad' | 'warn' | 'wait';
  text: string;
  sub?: string;
  key: number;
}

const ICON: Record<Feedback['tone'], string> = { good: '✓', bad: '✕', warn: '↺', wait: '…' };

/** Simple season glyphs (24×24, drawn in currentColor). */
export function SeasonGlyph({ season, size = 20 }: { season: number; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true as const, fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (season) {
    case 0: // fall leaf
      return (
        <svg {...common}>
          <path d="M5 19c0-8.5 5.5-14 14-14 0 8.5-5.5 14-14 14z" fill="currentColor" fillOpacity="0.25" />
          <path d="M5 19 14.5 9.5" />
        </svg>
      );
    case 1: // winter snowflake
      return (
        <svg {...common}>
          <path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" />
          <path d="m9.5 4.5 2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2" />
        </svg>
      );
    case 2: // spring sprout
      return (
        <svg {...common}>
          <path d="M12 21v-9" />
          <path d="M12 13c0-4-2.6-6.5-7-6.5 0 4 2.8 6.5 7 6.5zM12 10.5c0-4.2 2.6-6.8 7-6.8 0 4.2-2.8 6.8-7 6.8z" fill="currentColor" fillOpacity="0.25" />
        </svg>
      );
    default: // summer sun
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4.2" fill="currentColor" fillOpacity="0.25" />
          <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" />
        </svg>
      );
  }
}

const RING_R = 26;
const RING_C = 2 * Math.PI * RING_R;
/** Ring drawn around the submit button (viewBox 0 0 56 56). */
const BTN_R = 25.5;
const BTN_C = 2 * Math.PI * BTN_R;

export function Hud(props: {
  refs: InsetRefs;
  phase: Phase;
  season: number;
  prompt: string;
  remaining: number;
  engine: HarvestEngine;
  /** Today's statistics, for the projected rank. */
  stats: StatsState;
  feedback: Feedback | null;
  banner: { name: string; key: number } | null;
  reduced: boolean;
  onSubmit: (raw: string) => SubmitResult | null;
}) {
  const { engine, phase, season } = props;
  const [value, setValue] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const histRef = useRef<HTMLDivElement>(null);
  const [showBanner, setShowBanner] = useState(false);
  const [plus, setPlus] = useState(0);
  const live = phase === 'play';

  useEffect(() => {
    if (phase === 'play' || phase === 'transition') input.current?.focus({ preventScroll: true });
    if (phase === 'transition') setValue('');
    if (phase === 'ending') input.current?.blur();
  }, [phase, season]);

  useEffect(() => {
    if (!props.banner) return;
    setShowBanner(true);
    const id = setTimeout(() => setShowBanner(false), 1800);
    return () => clearTimeout(id);
  }, [props.banner]);

  const answers = engine.rounds[season]?.answers ?? [];
  useEffect(() => {
    if (answers.length) setPlus((p) => p + 1);
    const el = histRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [answers.length]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    audio.unlock();
    if (!live) return;
    const r = props.onSubmit(value);
    if (r && r.type !== 'empty') setValue(r.type === 'ambiguous' ? value : '');
    input.current?.focus({ preventScroll: true });
  };

  const urgent = live && props.remaining <= 5000;
  // The rank so far: this running total's percentile among everyone who has already finished
  // today. It can only firm up as you answer; the final rank is set when the harvest ends.
  const cmp = props.stats.status === 'ready' ? props.stats.cmp : null;
  const level = cmp?.level ?? null;
  const top = RANKS.length - 1;
  const above = level === null ? RANKS.length : top - level;
  const nextFill =
    level === null || cmp?.nextAt == null ? 0 : Math.max(0, Math.min(1, (engine.correct - cmp.levelFrom) / Math.max(1, cmp.nextAt - cmp.levelFrom)));
  const rankName = level !== null ? RANKS[level].name : props.stats.status === 'loading' ? '' : 'Unranked';
  const fb = props.feedback;
  const checking = [...engine.pending.values()].filter((p) => p.season === season).length;

  const secs = Math.max(0, Math.ceil(props.remaining / 1000));
  const frac = live || phase === 'ending' ? Math.max(0, Math.min(1, props.remaining / SEASON_MS)) : 1;
  const seasonName = SEASON_LABEL[SEASONS[season]];

  return (
    <div className={`hud hud-${phase}`}>
      <header className="topbar" ref={props.refs.top}>
        <div className="hud-pill tb-season" aria-label={`${seasonName}, season ${season + 1} of 4`}>
          <span className={`medallion med-${SEASONS[season]}`}>
            <SeasonGlyph season={season} size={20} />
          </span>
          <span className="tb-season-text">
            <span className="tb-season-name">{seasonName}</span>
            <span className="season-steps" aria-hidden="true">
              {SEASONS.map((s, i) => (
                <i key={s} className={`step step-${s}${i < season ? ' past' : i === season ? ' now' : ''}`} />
              ))}
            </span>
          </span>
        </div>

        <div className={`timer-ring${urgent ? ' urgent' : ''}`}>
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle className="tr-bg" cx="32" cy="32" r={RING_R} />
            <circle
              className="tr-fg"
              cx="32"
              cy="32"
              r={RING_R}
              strokeDasharray={RING_C}
              strokeDashoffset={RING_C * (1 - frac)}
            />
          </svg>
          <span className="timer" role="timer" aria-label={`${secs} seconds left`}>{secs}</span>
        </div>

        <div className="hud-pill tb-aura">
          <span className="tb-aura-text">
            <span className="aura-num" key={plus}>{engine.aura.toLocaleString()}</span>
            <span className="rank-name">{rankName}</span>
          </span>
          <span className="aura-orb" aria-hidden="true" />
          <span className="sr-only">aura</span>
          {plus > 0 && !props.reduced && (
            <span className="plus" key={`p${plus}`} aria-hidden="true">+100</span>
          )}
        </div>
      </header>

      <nav
        className="ladder"
        ref={props.refs.left}
        aria-label={
          level === null || !cmp
            ? 'Rank: worked out from your percentile among today’s farmers once others have finished.'
            : `Rank so far ${level + 1} of ${RANKS.length}: ${RANKS[level].name}, against ${cmp.others.toLocaleString()} ${cmp.others === 1 ? 'farmer' : 'farmers'} who finished today. ${above ? `${above} more above.` : 'Top rank.'}`
        }
      >
        <span className="ladder-cap" aria-hidden="true">{level === null ? 'Ranked vs. today' : above ? `${above} above` : 'Summit'}</span>
        <ol aria-hidden="true">
          {[...RANKS].reverse().map((r) => {
            const state = level === null ? 'locked' : r.level === level ? 'now' : r.level < level ? 'past' : r.level === level + 1 ? 'next' : 'locked';
            return (
              <li key={r.level} className={`rung rung-${state}${r.level === top ? ' rung-top' : ''}`}>
                <i className="box">
                  {state === 'next' && <b className="box-fill" style={{ height: `${nextFill * 100}%` }} />}
                </i>
                {(state === 'now' || state === 'past') && (
                  <span className="rung-name" key={r.level}>
                    {r.name}
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </nav>

      {showBanner && props.banner && (
        <div className="rank-banner" key={props.banner.key} role="status">
          <span className="rb-kicker">Rank so far</span>
          <span className="rb-name">{props.banner.name}</span>
        </div>
      )}

      <section className={`answer-panel ap-${SEASONS[season]}`} ref={props.refs.bottom}>
        <div id="af-feedback" className="feedback" aria-live="polite">
          {fb && live && (
            <span className={`fb fb-${fb.tone}`} key={fb.key}>
              <b aria-hidden="true">{ICON[fb.tone]}</b> {fb.text}
              {fb.sub && <span className="fb-sub">{fb.sub}</span>}
            </span>
          )}
        </div>
        <div className="ap-head">
          <span className="ap-tag">
            <SeasonGlyph season={season} size={14} />
            {seasonName} category
          </span>
          <span className="ap-right">
            {checking > 0 && (
              <span className="ap-checking" role="status" aria-label={`${checking} ${checking === 1 ? 'answer' : 'answers'} being checked`}>
                <i aria-hidden="true" /> {checking} checking
              </span>
            )}
            <span className="ap-count" aria-label={`${answers.length} accepted this season`}>
              <b>{answers.length}</b> found
            </span>
          </span>
        </div>
        <p className={`prompt${props.prompt ? '' : ' hidden'}`}>{props.prompt || ' '}</p>
        <form className="answer-form" onSubmit={submit} autoComplete="off">
          <input
            ref={input}
            className="answer-input"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={() => audio.unlock()}
            placeholder={live ? 'Type an answer…' : ''}
            aria-label="Your answer"
            name="af-answer"
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="send"
            maxLength={80}
            readOnly={!live}
            aria-describedby="af-feedback"
          />
          <span className={`submit-wrap${urgent ? ' urgent' : ''}`}>
            <svg className="submit-ring" viewBox="0 0 56 56" aria-hidden="true">
              <circle className="sr-bg" cx="28" cy="28" r={BTN_R} />
              <circle
                className="sr-fg"
                cx="28"
                cy="28"
                r={BTN_R}
                strokeDasharray={BTN_C}
                strokeDashoffset={BTN_C * (1 - frac)}
              />
            </svg>
            <button className="btn-submit" type="submit" disabled={!live} aria-label="Submit answer">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M5 12h13m-5.5-5.5L18 12l-5.5 5.5" stroke="currentColor" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
          </span>
        </form>
        <div className="harvested" ref={histRef}>
          {answers.length === 0 ? (
            <span className="harvested-empty">{live ? 'Correct answers collect here' : ''}</span>
          ) : (
            answers.map((a) => (
              <span key={a.entityId} className="chip">{a.name}</span>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
