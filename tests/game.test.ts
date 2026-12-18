import { describe, expect, it } from 'vitest';
import { CATEGORIES, CATEGORY_BY_ID, LEGACY_HARVESTS, TIERS, harvestCategories } from '../src/data/harvests';
import { Matcher } from '../src/game/matcher';
import { HarvestEngine } from '../src/game/engine';
import { RANKS } from '../src/config';
import { dayNumber, dayStartsAt, harvestForDay, msUntilNextDay } from '../src/game/daily';
import { farmState, growthFor } from '../src/game/growth';
import { normalize, compact, variants } from '../src/game/normalize';

const cat = (id: string) => CATEGORY_BY_ID.get(id)!;
const m = (id: string, input: string) => {
  const r = new Matcher(cat(id)).match(input);
  if (r.kind === 'match') return { kind: r.kind, name: r.entity.name, valid: r.entity.valid };
  return { kind: r.kind };
};

describe('data integrity', () => {
  it('keeps the 7 legacy harvests and a large category set', () => {
    expect(LEGACY_HARVESTS.length).toBe(7);
    expect(CATEGORIES.length).toBeGreaterThanOrEqual(90);
    const used = LEGACY_HARVESTS.flatMap((h) => h.categories);
    expect(new Set(used).size).toBe(used.length);
    for (const h of LEGACY_HARVESTS) {
      const cs = harvestCategories(h);
      expect(cs).toHaveLength(4);
      expect(new Set(cs.map((c) => c.domain)).size).toBeGreaterThanOrEqual(3);
    }
  });

  it('has four difficulty tiers of real, distinct categories', () => {
    const seasons = ['fall', 'winter', 'spring', 'summer'] as const;
    const seen = new Set<string>();
    for (const s of seasons) {
      const ids = TIERS[s];
      expect(ids.length, s).toBeGreaterThanOrEqual(20);
      for (const id of ids) {
        expect(CATEGORY_BY_ID.has(id), `${s}: ${id}`).toBe(true);
        expect(seen.has(id), `${id} in two tiers`).toBe(false);
        seen.add(id);
      }
      expect(new Set(ids.map((id) => CATEGORY_BY_ID.get(id)!.domain)).size, s).toBeGreaterThanOrEqual(5);
    }
  });

  it('every category is well-formed', () => {
    for (const c of CATEGORIES) {
      expect(c.answers.length, c.id).toBeGreaterThanOrEqual(6);
      expect(c.sources.length, c.id).toBeGreaterThan(0);
      const ids = c.answers.map((a) => a.id);
      expect(new Set(ids).size, `${c.id} duplicate ids`).toBe(ids.length);
      const all = [...c.answers, ...c.decoys].map((a) => a.id);
      expect(new Set(all).size, `${c.id} answer/decoy id clash`).toBe(all.length);
    }
  });

  it('every valid answer is recognized by its own canonical name', () => {
    for (const c of CATEGORIES) {
      const matcher = new Matcher(c);
      for (const a of c.answers) {
        const r = matcher.match(a.name);
        const fan = r.kind === 'fanout' && r.entities.some((e) => e.id === a.id);
        expect(fan || (r.kind === 'match' && r.entity.id === a.id), `${c.id}: ${a.name} → ${r.kind}`).toBe(true);
      }
    }
  });

  it('no canonical name of a valid answer collides with a decoy', () => {
    for (const c of CATEGORIES) {
      const decoyKeys = new Set(c.decoys.flatMap((d) => variants(normalize(d.name)).map(compact)));
      for (const a of c.answers) {
        expect(decoyKeys.has(compact(normalize(a.name))), `${c.id}: ${a.name}`).toBe(false);
      }
    }
  });
});

describe('answer recognition', () => {
  it('corrects obvious misspellings', () => {
    expect(m('film-nolan', 'intersteller')).toEqual({ kind: 'match', name: 'Interstellar', valid: true });
    expect(m('film-nolan', 'dark knight')).toMatchObject({ name: 'The Dark Knight' });
    expect(m('sports-nba-mvp', 'michael jordon')).toMatchObject({ name: 'Michael Jordan', valid: true });
    expect(m('sports-nba-mvp', 'lebron')).toMatchObject({ name: 'LeBron James' });
    expect(m('geo-olympic-hosts', 'usa')).toMatchObject({ name: 'United States', valid: true });
    expect(m('geo-olympic-hosts', 'south koera')).toMatchObject({ name: 'South Korea', valid: true });
    expect(m('geo-olympic-hosts', 'united kindgom')).toMatchObject({ name: 'United Kingdom', valid: true });
    expect(m('film-dicaprio', 'titanc')).toMatchObject({ name: 'Titanic' });
    expect(m('film-dicaprio', 'WOLF OF WALL ST')).toMatchObject({ name: 'The Wolf of Wall Street' });
    expect(m('geo-germany-borders', 'Czech Republic')).toMatchObject({ name: 'Czechia' });
    expect(m('sports-f1-champions', 'raikkonen')).toMatchObject({ name: 'Kimi Raikkonen' });
    expect(m('sports-wimbledon-men', 'Björn Borg')).toMatchObject({ name: 'Bjorn Borg' });
    expect(m('gaming-pokemon-gen1', 'charzard')).toMatchObject({ name: 'Charizard' });
    expect(m('film-pixar', 'wall-e')).toMatchObject({ name: 'WALL-E' });
  });

  it('resolves recognizable wrong answers to themselves, not to a near valid answer', () => {
    expect(m('film-dicaprio', 'napolean dynamite')).toEqual({ kind: 'match', name: 'Napoleon Dynamite', valid: false });
    expect(m('film-dicaprio', 'avatr')).toEqual({ kind: 'match', name: 'Avatar', valid: false });
    expect(m('film-nolan', 'batman')).toEqual({ kind: 'match', name: 'Batman', valid: false });
    expect(m('geo-germany-borders', 'italy')).toMatchObject({ valid: false });
    expect(m('film-bond', 'never say never again')).toMatchObject({ valid: false });
    expect(m('film-pixar', 'shrek')).toMatchObject({ valid: false });
    expect(m('sports-wimbledon-men', 'lendl')).toEqual({ kind: 'none' });
  });

  it('is conservative with short and ambiguous input', () => {
    expect(m('film-nolan', 'int')).toEqual({ kind: 'none' });
    expect(m('film-nolan', 'xyzzy')).toEqual({ kind: 'none' });
    expect(m('sports-nba-mvp', 'james').kind).not.toBe('match');
    expect(m('geo-olympic-hosts', 'korea').kind).toBe('ambiguous');
    expect(m('sports-nba-mvp', 'malone').kind).not.toBe('match');
    expect(m('general-presidents-20th', 'roosevelt').kind).not.toBe('match');
    expect(m('general-presidents-20th', 'george bush').kind).toBe('ambiguous');
    expect(m('general-presidents-20th', 'kennedy')).toMatchObject({ name: 'John F. Kennedy' });
    expect(m('film-pixar', 'toy story 6').kind).toBe('none');
  });

  it('keeps numbered sequels apart', () => {
    expect(m('film-pixar', 'toy story 3')).toMatchObject({ name: 'Toy Story 3' });
    expect(m('film-pixar', 'toy stroy 3')).toMatchObject({ name: 'Toy Story 3' });
    expect(m('film-mcu', 'iron man 2')).toMatchObject({ name: 'Iron Man 2' });
  });
});

describe('engine', () => {
  const cats = harvestCategories(LEGACY_HARVESTS[0]);
  it('scores, rejects duplicates by entity and tracks rank', () => {
    const e = new HarvestEngine(cats);
    expect(e.submit(0, 'France', 100)).toMatchObject({ type: 'correct' });
    expect(e.submit(0, 'france', 200)).toMatchObject({ type: 'duplicate' });
    expect(e.submit(0, 'Holland', 300)).toMatchObject({ type: 'correct' });
    expect(e.submit(0, 'The Netherlands', 400)).toMatchObject({ type: 'duplicate', name: 'Netherlands' });
    expect(e.submit(0, 'Italy', 500)).toMatchObject({ type: 'incorrect', name: 'Italy' });
    expect(e.submit(0, 'qwerty', 600)).toMatchObject({ type: 'unrecognized' });
    expect(e.submit(0, '   ', 600)).toMatchObject({ type: 'empty' });
    expect(e.aura).toBe(200);
    expect(e).not.toHaveProperty('rank'); // ranks are relative: worked out from the day's statistics
  });

  it('carries aura across seasons and detects category completion', () => {
    const e = new HarvestEngine(cats);
    const germany = cats[0].answers.map((a) => a.name);
    let last;
    for (const n of germany) last = e.submit(0, n, 1);
    expect(last).toMatchObject({ type: 'correct', complete: true });
    expect(e.submit(0, 'France', 2)).toMatchObject({ type: 'closed' });
    expect(e.submit(1, 'Titanic', 3)).toMatchObject({ type: 'correct' });
    expect(e.correct).toBe(10);
  });

  it('replays to an identical state', () => {
    const e = new HarvestEngine(cats);
    ['Austria', 'Poland', 'Spain', 'austria'].forEach((x, i) => e.submit(0, x, i));
    e.submit(1, 'Inception', 10);
    const r = HarvestEngine.replay(cats, e.submissions);
    expect(r.answers).toEqual(e.answers);
  });

  it('fans out shared names to each valid entity', () => {
    const h5 = harvestCategories(LEGACY_HARVESTS[4]);
    const e = new HarvestEngine(h5);
    expect(e.submit(0, 'kill bill', 1)).toMatchObject({ type: 'correct', answer: { name: 'Kill Bill: Volume 1' } });
    expect(e.submit(0, 'kill bill', 2)).toMatchObject({ type: 'correct', answer: { name: 'Kill Bill: Volume 2' } });
    expect(e.submit(0, 'kill bill', 3)).toMatchObject({ type: 'duplicate' });
  });
});

describe('ranks and growth', () => {
  it('has nine ranks, from Aura Bankruptcy to The Chosen One', () => {
    expect(RANKS).toHaveLength(9);
    expect(RANKS[0].name).toBe('Aura Bankruptcy');
    expect(RANKS[8]).toMatchObject({ name: 'The Chosen One', minPercentile: 99 });
  });
  it('grows the farm on every answer while playing', () => {
    for (let n = 1; n <= 60; n++) expect(growthFor(n).label.length).toBeGreaterThan(0);
    for (let n = 1; n <= 60; n++) expect(JSON.stringify(farmState(n)), String(n)).not.toBe(JSON.stringify(farmState(n - 1)));
    expect(farmState(5).house).toBe(1);
    expect(farmState(10)).toMatchObject({ house: 2, path: true });
    expect(farmState(15).windmill).toBe(true);
    expect(farmState(50).bonus + farmState(50).stars).toBeGreaterThan(farmState(40).bonus + farmState(40).stars);
    expect(farmState(0).orchard).toBe(0);
  });
  it('keeps the rank set pieces for the final transformation', () => {
    // However many answers, play alone never builds them: they come from the percentile.
    for (let n = 0; n <= 80; n++) {
      expect(farmState(n), String(n)).toMatchObject({ level: 0, market: false, banners: false, obelisks: false, islets: false, orbs: false, crown: false, sigil: false, beam: 0 });
      expect(farmState(n).house).toBeLessThanOrEqual(2);
    }
  });
  it('applies each rank’s transformation on top of the answer growth', () => {
    expect(farmState(0, 1).house).toBe(1);
    expect(farmState(1, 2)).toMatchObject({ house: 2, path: true });
    expect(farmState(1, 3)).toMatchObject({ windmill: true });
    expect(farmState(1, 4).market).toBe(true);
    expect(farmState(1, 5)).toMatchObject({ house: 3, banners: true, treeGold: 1, market: true });
    expect(farmState(1, 6)).toMatchObject({ house: 4, obelisks: true });
    expect(farmState(1, 7)).toMatchObject({ islets: true, orbs: true });
    expect(farmState(1, 8)).toMatchObject({ house: 5, crown: true, sigil: true, beam: 1, treeGlow: 1, level: 8 });
    // A low rank never takes away what the answers grew.
    expect(farmState(30, 1)).toMatchObject({ house: 2, windmill: true, treeGold: 1 });
    for (const n of [0, 7, 22, 45]) {
      for (let lv = 0; lv <= 8; lv++) {
        const a = farmState(n);
        const b = farmState(n, lv);
        expect([b.orchard, b.stars, b.bonus, b.barn], `${n}/${lv}`).toEqual([a.orchard, a.stars, a.bonus, a.barn]);
        expect(b.house).toBeGreaterThanOrEqual(a.house);
      }
    }
  });
});

describe('daily schedule', () => {
  it('numbers days from 1 Dec 2026 and is deterministic', () => {
    expect(dayNumber(Date.UTC(2026, 11, 1, 5))).toBe(1);
    expect(dayNumber(Date.UTC(2026, 11, 14, 12))).toBe(14);
  });

  it('rolls over at midnight New York time, across daylight saving', () => {
    // 1 Dec 2026, 11:59 p.m. EST is 04:59 UTC on 2 Dec; 12:00 a.m. EST is 05:00 UTC.
    expect(dayNumber(Date.UTC(2026, 11, 2, 4, 59))).toBe(1);
    expect(dayNumber(Date.UTC(2026, 11, 2, 5, 0))).toBe(2);
    expect(dayStartsAt(2)).toBe(Date.UTC(2026, 11, 2, 5));
    expect(msUntilNextDay(Date.UTC(2026, 11, 16, 16, 0))).toBe(13 * 3_600_000);
    // Summer (EDT, UTC−4): 1 Jul 2027 starts at 04:00 UTC.
    const jul1 = dayNumber(Date.UTC(2027, 6, 1, 4, 0));
    expect(dayNumber(Date.UTC(2027, 6, 1, 3, 59))).toBe(jul1 - 1);
    expect(dayStartsAt(jul1)).toBe(Date.UTC(2027, 6, 1, 4));
    // The spring-forward and fall-back days still start at local midnight.
    expect(dayStartsAt(dayNumber(Date.UTC(2027, 2, 14, 12)))).toBe(Date.UTC(2027, 2, 14, 5));
    expect(dayStartsAt(dayNumber(Date.UTC(2027, 10, 7, 12)))).toBe(Date.UTC(2027, 10, 7, 4));
  });

  it('is deterministic', () => {
    for (let d = 1; d < 60; d++) expect(harvestForDay(d)).toEqual(harvestForDay(d));
    const firstWeek = new Set(Array.from({ length: 7 }, (_, i) => harvestForDay(i + 1).id));
    expect(firstWeek.size).toBe(7);
    for (let d = 1; d < 200; d++) expect(harvestForDay(d).id).not.toBe(harvestForDay(d + 1).id);
  });

  it('served one category per tier with four different domains before the question bank', () => {
    const seasons = ['fall', 'winter', 'spring', 'summer'] as const;
    for (let d = 1; d < 16; d++) {
      const h = harvestForDay(d);
      expect(h.id).toBe(`t${d}`);
      h.categories.forEach((id, k) => expect(TIERS[seasons[k]], `${d}:${id}`).toContain(id));
      const domains = h.categories.map((id) => CATEGORY_BY_ID.get(id)!.domain);
      expect(new Set(domains).size, `day ${d}`).toBe(4);
    }
  });

  it('keeps a stored legacy or tiered harvest stable', () => {
    const legacy = harvestForDay(3, { harvestId: 'h02' } as never);
    expect(legacy.id).toBe('h02');
    const cats = harvestForDay(9).categories;
    const kept = harvestForDay(3, { harvestId: 't3', categories: cats } as never);
    expect(kept.categories).toEqual(cats);
  });
});
