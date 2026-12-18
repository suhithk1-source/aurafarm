import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  COMPLETE_HOLD_MS, DESCENT_MS, RANKS, SEASON_MS, SEASONS, TRANSITION_MS, TRANSITION_MS_REDUCED,
} from './config';
import { dayNumber, harvestCategories, harvestForDay } from './game/daily';
import { HarvestEngine, type Judgements, type SubmitResult } from './game/engine';
import { answerValidator, CHECK_TIMEOUT_MS, verdictOf, type Validator } from './game/validator';
import { flushQueue, queueResult, resultFromRecord } from './stats/client';
import { applyOneTimeReset, store, streak, type DailyRecord, type Prefs } from './game/storage';
import { audio } from './audio/audio';
import { World } from './scene/World';
import { Landing } from './ui/Landing';
import { Hud, type Feedback } from './ui/Hud';
import { Results } from './ui/Results';
import { HowTo } from './ui/HowTo';
import { Corner } from './ui/Corner';
import { SeasonCard } from './ui/SeasonCard';
import { rankView, useHarvestStats } from './ui/Compare';
import { useSystemReducedMotion, useVisualViewport } from './ui/util';

export type Phase = 'landing' | 'descent' | 'play' | 'transition' | 'ending' | 'harvest';

export interface InsetRefs {
  top: React.RefObject<HTMLDivElement>;
  bottom: React.RefObject<HTMLDivElement>;
  left: React.RefObject<HTMLDivElement>;
  right: React.RefObject<HTMLDivElement>;
}

export function App() {
  const day = useMemo(() => {
    // Tests can play a chosen day: ?debug&day=20 (debug builds of the page only; nothing else changes).
    const q = new URLSearchParams(location.search);
    const d = Number(q.get('day'));
    return q.has('debug') && Number.isInteger(d) && d >= 1 ? d : dayNumber();
  }, []);
  const harvest = useMemo(() => {
    applyOneTimeReset(day);
    return harvestForDay(day, store.loadDaily(day));
  }, [day]);
  const categories = useMemo(() => harvestCategories(harvest), [harvest]);

  const appRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<World | null>(null);
  const engineRef = useRef(new HarvestEngine(categories));
  const recordRef = useRef<DailyRecord | null>(null);
  const finishingRef = useRef(false);
  const timeoutsRef = useRef<number[]>([]);
  const fbKey = useRef(0);
  const validatorRef = useRef<Validator | null>(null);
  const judgementsRef = useRef<Judgements>(new Map());
  /** Checks in flight, by submission id. */
  const checksRef = useRef(new Map<number, Promise<void>>());
  const phaseRef = useRef<Phase>('landing');
  const seasonRef = useRef(0);

  const [phase, setPhase] = useState<Phase>('landing');
  const [season, setSeason] = useState(0);
  const [remaining, setRemaining] = useState(SEASON_MS);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [banner, setBanner] = useState<{ name: string; key: number } | null>(null);
  const [card, setCard] = useState<{ kicker: string; title: string; sub?: string; key: number } | null>(null);
  const [howTo, setHowTo] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(store.loadPrefs);
  const [reducedPref, setReducedPref] = useState<'system' | 'on'>(() => (localStorage.getItem('aurafarm:v2:rm') === 'on' ? 'on' : 'system'));
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  phaseRef.current = phase;
  seasonRef.current = season;
  const systemReduced = useSystemReducedMotion();
  const reduced = reducedPref === 'on' || systemReduced;

  useVisualViewport(appRef);

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timeoutsRef.current.push(id);
  };

  /* ───────── persistence helpers ───────── */
  const save = () => recordRef.current && store.saveDaily(recordRef.current);

  const writeHistory = () => {
    const e = engineRef.current;
    store.saveHistoryEntry({ day, correct: e.correct, aura: e.aura });
  };

  /* ───────── answer checking (open questions) ───────── */
  /** Show the outcome of a check that finished while the game went on. */
  const afterCheck = (r: SubmitResult | null, s: number) => {
    const rec = recordRef.current;
    const engine = engineRef.current;
    if (!r || !rec) return;
    rec.submissions = engine.submissions.slice();
    save();
    const here = phaseRef.current === 'play' && seasonRef.current === s;
    const key = ++fbKey.current;
    if (r.type === 'correct') {
      worldRef.current?.setFarm(engine.correct);
      audio.correct(engine.rounds[s].answers.length);
      if (here) setFeedback({ tone: 'good', text: '+100 aura', sub: r.answer.name, key });
    } else if (here && r.type === 'incorrect') {
      setFeedback({ tone: 'bad', text: 'Not quite', sub: r.name || undefined, key });
    } else if (here && r.type === 'duplicate') {
      setFeedback({ tone: 'warn', text: 'Already answered', sub: r.name, key });
    }
    rerender();
  };

  const runCheck = (id: number) => {
    const engine = engineRef.current;
    const p = engine.pending.get(id);
    if (!p || checksRef.current.has(id)) return;
    const v = validatorRef.current;
    const ask = v ? v.check({ day, questionId: categories[p.season].id, answer: p.raw, key: p.key, name: p.key.startsWith('raw:') ? undefined : p.name }).catch(() => null) : Promise.resolve(null);
    const task = ask.then((res) => {
      checksRef.current.delete(id);
      if (engineRef.current !== engine) return;
      afterCheck(engine.resolve(id, verdictOf(res), res?.canonical), p.season);
    });
    checksRef.current.set(id, task);
  };

  /* ───────── scene + restore ───────── */
  useEffect(() => {
    const world = new World(sceneRef.current!, { reducedMotion: reduced, quality: prefs.quality });
    worldRef.current = world;
    if (new URLSearchParams(location.search).has('debug')) {
      (window as unknown as Record<string, unknown>).__af = {
        world,
        engine: () => engineRef.current,
        rec: () => recordRef.current,
        today: dayNumber,
        modes: (d: number) => harvestCategories(harvestForDay(d)).map((c) => c.mode ?? 'closed'),
      };
    }
    const rec = store.loadDaily(day);
    if (rec && rec.harvestId === harvest.id) {
      recordRef.current = rec;
      const engine = HarvestEngine.replay(categories, rec.submissions);
      engineRef.current = engine;
      if (!rec.finishedAt) {
        const k = rec.seasons.length - 1;
        const s = rec.seasons[k];
        const now = Date.now();
        if (s && !s.endedAt && now - s.startedAt < SEASON_MS && !engine.rounds[k].complete) {
          // Mid-season reload: resume with the time that is genuinely left.
          world.setFarm(engine.correct, false);
          world.setSeason(SEASONS[k], true);
          world.setMode('play');
          audio.setSeason(SEASONS[k]);
          setSeason(k);
          setRemaining(SEASON_MS - (now - s.startedAt));
          setPhase('play');
        } else if (s) {
          if (!s.endedAt) {
            s.endedAt = Math.min(now, s.startedAt + SEASON_MS);
            s.reason = engine.rounds[k].complete ? 'complete' : 'time';
          }
          if (k >= SEASONS.length - 1) {
            engine.settleAll('e');
            rec.submissions = engine.submissions.slice();
            rec.finishedAt = s.endedAt;
            writeHistory();
          }
          store.saveDaily(rec);
          setSeason(k);
        }
      }
    }
    // A finished game that hasn't reached the statistics yet (offline, closed early) is
    // queued now; queueResult ignores games already sent.
    if (recordRef.current?.finishedAt) {
      const r = recordRef.current;
      const result = resultFromRecord(r, engineRef.current);
      store.saveDaily(r);
      queueResult(result);
    }
    void flushQueue();
    // Answer checking for open questions: when the checker is reachable, unlisted answers are
    // checked (and decisions already on record apply at once); otherwise they don't count.
    void answerValidator().then(async (v) => {
      validatorRef.current = v;
      if (!v) return;
      engineRef.current.setChecking(true);
      try {
        judgementsRef.current = await v.judgements(day);
        engineRef.current.addJudgements(judgementsRef.current);
      } catch {
        /* the answer lists still apply */
      }
      if (!recordRef.current?.finishedAt) for (const id of engineRef.current.pending.keys()) runCheck(id);
    });
    // Warm up audio while the player reads the landing page, so Play responds instantly.
    const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (idle) idle(() => audio.prepare(), { timeout: 1500 });
    else window.setTimeout(() => audio.prepare(), 600);
    const onResize = () => world.resize();
    window.addEventListener('resize', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    rerender();
    return () => {
      timeoutsRef.current.forEach(clearTimeout);
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      world.destroy();
      worldRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => worldRef.current?.setReducedMotion(reduced), [reduced]);
  useEffect(() => {
    audio.setPrefs(prefs);
    store.savePrefs(prefs);
    worldRef.current?.setQuality(prefs.quality);
  }, [prefs]);
  useEffect(() => {
    localStorage.setItem('aurafarm:v2:rm', reducedPref);
  }, [reducedPref]);

  /* ───────── season flow ───────── */
  const startSeason = useCallback((k: number) => {
    const rec = recordRef.current!;
    rec.seasons[k] = { startedAt: Date.now() };
    save();
    setSeason(k);
    setRemaining(SEASON_MS);
    setFeedback(null);
    setCard(null);
    setPhase('play');
  }, []);

  const finish = useCallback(() => {
    const rec = recordRef.current!;
    if (rec.finishedAt || finishingRef.current) return;
    finishingRef.current = true;
    const engine = engineRef.current;
    const started = Date.now();
    setPhase('ending');
    audio.harvest();
    // Answers still being checked are settled first, so results and statistics are final.
    const checks = Promise.all([...checksRef.current.values()]);
    void Promise.race([checks, new Promise((r) => setTimeout(r, CHECK_TIMEOUT_MS + 500))]).then(() => {
      engine.settleAll('e');
      rec.submissions = engine.submissions.slice();
      rec.finishedAt = Date.now();
      const result = resultFromRecord(rec, engine);
      save();
      writeHistory();
      queueResult(result);
      later(() => {
        worldRef.current?.setMode('harvest');
        setPhase('harvest');
      }, Math.max(0, (reduced ? 400 : 1300) - (Date.now() - started)));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced]);

  /** Advance from season k to k+1 with a short transition that costs no play time. */
  const transitionTo = useCallback(
    (next: number) => {
      const world = worldRef.current!;
      setPhase('transition');
      setSeason(next);
      setCard({ kicker: `Season ${next + 1} of 4`, title: labelOf(next), key: Date.now() });
      world.setSeason(SEASONS[next]);
      audio.setSeason(SEASONS[next]);
      audio.seasonChange();
      later(() => startSeason(next), reduced ? TRANSITION_MS_REDUCED : TRANSITION_MS);
    },
    [reduced, startSeason],
  );

  /** Close the current season exactly once. */
  const endSeason = useCallback(
    (reason: 'time' | 'complete') => {
      const rec = recordRef.current;
      if (!rec) return;
      const k = rec.seasons.length - 1;
      const s = rec.seasons[k];
      if (!s || s.endedAt) return;
      s.endedAt = reason === 'time' ? s.startedAt + SEASON_MS : Date.now();
      s.reason = reason;
      save();
      if (k >= SEASONS.length - 1) finish();
      else transitionTo(k + 1);
    },
    [finish, transitionTo],
  );

  // Deadline-based timer (accurate across throttled/inactive tabs).
  useEffect(() => {
    if (phase !== 'play') return;
    let lastTick = -1;
    const id = window.setInterval(() => {
      const rec = recordRef.current;
      const s = rec?.seasons[rec.seasons.length - 1];
      if (!s || s.endedAt) return;
      const left = SEASON_MS - (Date.now() - s.startedAt);
      setRemaining(Math.max(0, left));
      const sec = Math.ceil(left / 1000);
      if (sec <= 5 && sec > 0 && sec !== lastTick) {
        lastTick = sec;
        audio.tick(sec <= 2);
      }
      if (left <= 0) endSeason('time');
    }, 100);
    return () => clearInterval(id);
  }, [phase, endSeason]);

  /* ───────── play / continue ───────── */
  const onPlay = useCallback(() => {
    audio.unlock();
    const world = worldRef.current!;
    const rec = recordRef.current;
    if (rec?.finishedAt) {
      world.setFarm(engineRef.current.correct, false);
      world.setSeason('summer', true);
      audio.setSeason('summer');
      world.setMode('harvest');
      setPhase('harvest');
      return;
    }
    if (rec) {
      // Between seasons after a reload: continue with the next season.
      const k = rec.seasons.length - 1;
      world.setFarm(engineRef.current.correct, false);
      world.setSeason(SEASONS[k], true);
      world.setMode('play');
      transitionTo(k + 1);
      return;
    }
    setPhase('descent');
    audio.setSeason('fall');
    audio.descent();
    world.setSeason('fall');
    world.startDescent(() => {
      recordRef.current = { v: 2, day, harvestId: harvest.id, categories: [...harvest.categories], seasons: [], submissions: [] };
      engineRef.current = new HarvestEngine(categories, { checking: !!validatorRef.current, judgements: judgementsRef.current });
      checksRef.current.clear();
      finishingRef.current = false;
      // No title cards: Fall starts the moment the camera lands.
      startSeason(0);
    });
    // Safety net if the animation frame loop is throttled.
    void DESCENT_MS;
  }, [categories, day, harvest.id, reduced, startSeason, transitionTo]);

  /* ───────── answers ───────── */
  const onSubmit = useCallback(
    (raw: string): SubmitResult | null => {
      const rec = recordRef.current;
      if (phase !== 'play' || !rec) return null;
      const k = rec.seasons.length - 1;
      const s = rec.seasons[k];
      if (!s || s.endedAt) return null;
      const t = Date.now() - s.startedAt;
      if (t >= SEASON_MS) {
        endSeason('time');
        return { type: 'closed' };
      }
      const engine = engineRef.current;
      const r = engine.submit(k, raw, t);
      if (r.type === 'empty' || r.type === 'closed') return r;
      rec.submissions = engine.submissions.slice();
      save();
      const key = ++fbKey.current;
      switch (r.type) {
        case 'correct':
          worldRef.current?.setFarm(engine.correct);
          audio.correct(engine.rounds[k].answers.length);
          if (r.complete) {
            setFeedback({ tone: 'good', text: 'Category complete!', sub: 'Every answer found', key });
            later(() => endSeason('complete'), COMPLETE_HOLD_MS);
            rerender();
            return r;
          }
          setFeedback({ tone: 'good', text: '+100 aura', sub: r.corrected ? r.answer.name : undefined, key });
          break;
        case 'incorrect':
          audio.wrong();
          setFeedback({ tone: 'bad', text: 'Not quite', sub: r.name || undefined, key });
          break;
        case 'duplicate':
          audio.soft();
          setFeedback({ tone: 'warn', text: 'Already answered', sub: r.name, key });
          break;
        case 'ambiguous':
          audio.soft();
          setFeedback({ tone: 'warn', text: 'Be more specific', key });
          break;
        case 'unrecognized':
          audio.wrong();
          setFeedback({ tone: 'bad', text: 'Not recognized', key });
          break;
        case 'pending':
          audio.soft();
          setFeedback({ tone: 'wait', text: 'Checking…', sub: r.name, key });
          runCheck(r.id);
          break;
      }
      rerender();
      return r;
    },
    [phase, endSeason],
  );

  /* ───────── insets so the farm frames itself around the UI ───────── */
  const insetRefs: InsetRefs = {
    top: useRef<HTMLDivElement>(null),
    bottom: useRef<HTMLDivElement>(null),
    left: useRef<HTMLDivElement>(null),
    right: useRef<HTMLDivElement>(null),
  };
  useLayoutEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    const measure = () => {
      const app = appRef.current?.getBoundingClientRect();
      if (!app) return;
      const r = (x: React.RefObject<HTMLDivElement>) => {
        const b = x.current?.getBoundingClientRect();
        return b && b.width > 0 && b.height > 0 ? b : null;
      };
      const top = r(insetRefs.top);
      const bottom = r(insetRefs.bottom);
      const left = r(insetRefs.left);
      const right = r(insetRefs.right);
      const wide = app.width >= 820;
      world.resize();
      world.setInsets({
        top: top ? top.bottom - app.top + 8 : 12,
        bottom: bottom ? app.bottom - bottom.top + 8 : 12,
        left: left && wide ? left.right - app.left + 8 : 8,
        right: right && wide ? app.right - right.left + 8 : 8,
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    Object.values(insetRefs).forEach((x) => x.current && ro.observe(x.current));
    if (appRef.current) ro.observe(appRef.current);
    return () => ro.disconnect();
  });

  const engine = engineRef.current;
  const rec = recordRef.current;
  const history = store.loadHistory();
  const done = !!rec?.finishedAt;
  const between = !!rec && !done && phase === 'landing';
  const playing = phase === 'play' || phase === 'transition' || phase === 'ending';
  const seasonName = SEASONS[season];

  /* ───────── ranks: the percentile among today's finishers ───────── */
  // While playing, the running total is compared with everyone who has already finished (a
  // projection: it only firms up when the game ends); after the harvest, the final total is.
  const stats = useHarvestStats(day, engine.correct, playing || phase === 'harvest', phase === 'harvest');
  const projected = playing && stats.status === 'ready' ? stats.cmp.level : null;
  const view = rankView(stats, engine.correct);
  const farmLevel = phase === 'harvest' && view.kind === 'ranked' ? view.rank.level : 0;
  const lastProjected = useRef<number | null>(null);
  useEffect(() => {
    const prev = lastProjected.current;
    lastProjected.current = projected;
    if (phase === 'play' && projected !== null && prev !== null && projected > prev) {
      audio.rankUp();
      setBanner({ name: RANKS[projected].name, key: ++fbKey.current });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projected]);
  // The final farm transformation follows the rank the percentile earns (and moves with it
  // while the rankings are provisional).
  const shownLevel = useRef(0);
  useEffect(() => {
    const world = worldRef.current;
    if (phase !== 'harvest' || !world) return;
    if (farmLevel > shownLevel.current && farmLevel > 0) audio.rankUp();
    shownLevel.current = farmLevel;
    world.setRank(farmLevel);
  }, [phase, farmLevel]);

  return (
    <div ref={appRef} className={`app phase-${phase} season-${seasonName}${reduced ? ' reduced' : ''} rank-${farmLevel}`}>
      <div ref={sceneRef} className="scene" onPointerDown={() => audio.unlock()} />
      {phase === 'harvest' && worldRef.current && <InspectLayer world={worldRef.current} />}
      {(phase === 'landing' || phase === 'descent') && (
        <Landing
          insetRef={insetRefs.top}
          leaving={phase === 'descent'}
          day={day}
          done={done}
          resume={between ? labelOf(rec!.seasons.length) : null}
          streak={streak(history, day)}
          onPlay={onPlay}
          onHowTo={() => setHowTo(true)}
        />
      )}
      {playing && (
        <Hud
          refs={insetRefs}
          phase={phase}
          season={season}
          prompt={phase === 'play' || phase === 'ending' ? categories[season].prompt : ''}
          remaining={phase === 'play' ? remaining : phase === 'ending' ? 0 : SEASON_MS}
          engine={engine}
          stats={stats}
          feedback={feedback}
          banner={banner}
          reduced={reduced}
          onSubmit={onSubmit}
        />
      )}
      {card && phase === 'transition' && <SeasonCard {...card} />}
      {phase === 'ending' && <SeasonCard kicker="Summer ends" title="Harvest complete" key="end" />}
      {phase === 'harvest' && worldRef.current && (
        <Results
          refs={insetRefs}
          day={day}
          engine={engine}
          stats={stats}
          world={worldRef.current}
          streak={streak(history, day)}
        />
      )}
      <Corner
        prefs={prefs}
        reducedPref={reducedPref}
        compact={playing}
        onPrefs={(p) => {
          audio.unlock();
          setPrefs(p);
        }}
        onReduced={setReducedPref}
        onHowTo={() => setHowTo(true)}
      />
      {howTo && <HowTo onClose={() => setHowTo(false)} />}
    </div>
  );
}

function labelOf(k: number) {
  return ['Fall', 'Winter', 'Spring', 'Summer'][k] ?? 'Summer';
}

/** Pointer controls for rotating/zooming the finished farm. */
function InspectLayer({ world }: { world: World }) {
  useEffect(() => {
    const el = world.renderer.domElement;
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const down = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.style.cursor = 'grabbing';
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        pinch = Math.hypot(a.x - b.x, a.y - b.y);
      }
    };
    const move = (e: PointerEvent) => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p.x;
      const dy = e.clientY - p.y;
      p.x = e.clientX;
      p.y = e.clientY;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0) world.zoomBy(d / pinch);
        pinch = d;
        return;
      }
      world.rotateBy(dx, dy);
    };
    const up = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      el.style.cursor = 'grab';
      if (pointers.size < 2) pinch = 0;
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      world.zoomBy(Math.exp(-e.deltaY * 0.0015));
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', wheel, { passive: false });
    el.style.touchAction = 'none';
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('wheel', wheel);
      el.style.touchAction = '';
    };
  }, [world]);
  return null;
}
