import type { Submission } from './engine';

const NS = 'aurafarm:v2:';
const NS_V1 = 'aurafarm:v1:';

export interface SeasonTiming {
  /** When answer input opened for this season (epoch ms). */
  startedAt: number;
  endedAt?: number;
  reason?: 'time' | 'complete';
}

/** Everything needed to rebuild a day's game after a reload. */
export interface DailyRecord {
  v: 2;
  day: number;
  harvestId: string;
  /** The four category ids played (so later data updates can't change a saved game). */
  categories?: string[];
  seasons: SeasonTiming[];
  submissions: Submission[];
  finishedAt?: number;
  /** Random id for this game's statistics submission (reused on every retry). */
  resultId?: string;
}

export interface HistoryEntry {
  day: number;
  correct: number;
  aura: number;
  /** Older entries kept the fixed-threshold rank; ranks are relative now, so new ones don't. */
  rank?: string;
}

export interface Prefs {
  muted: boolean;
  music: boolean;
  sfx: boolean;
  quality: 'high' | 'low';
  seenHowTo: boolean;
}

const DEFAULT_PREFS: Prefs = { muted: false, music: true, sfx: true, quality: 'high', seenHowTo: false };

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or disabled: the game still plays, it just won't persist */
  }
}

/**
 * Bump to give every player a fresh attempt at the current day (e.g. after a playtest).
 * Each browser applies a given token once, clearing only that day's record.
 */
const RESET_TOKEN = '2026-12-16-eastern-reset';

export function applyOneTimeReset(day: number) {
  try {
    if (localStorage.getItem(`${NS}reset`) === RESET_TOKEN) return;
    localStorage.removeItem(`${NS}day:${day}`);
    localStorage.setItem(`${NS}reset`, RESET_TOKEN);
  } catch {
    /* storage unavailable */
  }
}

export const store = {
  loadDaily: (day: number) => read<DailyRecord | null>(`${NS}day:${day}`, null),
  saveDaily: (r: DailyRecord) => write(`${NS}day:${r.day}`, r),
  /** v1 history is merged in so existing streaks carry over. */
  loadHistory: (): Record<number, HistoryEntry> => ({
    ...read<Record<number, HistoryEntry>>(`${NS_V1}history`, {}),
    ...read<Record<number, HistoryEntry>>(`${NS}history`, {}),
  }),
  saveHistoryEntry: (e: HistoryEntry) => {
    const h = read<Record<number, HistoryEntry>>(`${NS}history`, {});
    h[e.day] = e;
    write(`${NS}history`, h);
  },
  loadPrefs: (): Prefs => {
    const v1 = read<Partial<Prefs>>(`${NS_V1}prefs`, {});
    return { ...DEFAULT_PREFS, muted: v1.muted ?? false, ...read<Partial<Prefs>>(`${NS}prefs`, {}) };
  },
  savePrefs: (p: Prefs) => write(`${NS}prefs`, p),
};

/** Consecutive days played, ending today (or yesterday if today isn't played yet). */
export function streak(history: Record<number, HistoryEntry>, today: number): number {
  let d = history[today] ? today : today - 1;
  let n = 0;
  while (history[d]) {
    n++;
    d--;
  }
  return n;
}
