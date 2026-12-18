/**
 * End-to-end checks against the production build (`npm run build` first).
 * Runs `vite preview`, drives the game in headless Chromium and asserts the core rules.
 * Usage: npm run e2e
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require('playwright');
} catch {
  playwright = require('/opt/node22/lib/node_modules/playwright');
}
const { chromium, devices } = playwright;

const PORT = 4179;
const URL = `http://localhost:${PORT}/?debug`;
const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
await new Promise((r) => setTimeout(r, 2500));

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failures = 0;
async function test(name, fn, ctxOpts = { viewport: { width: 1280, height: 800 } }) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  try {
    await fn(page);
    assert.deepEqual(errors, [], 'page errors');
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failures++;
    console.log(`  ✗ ${name}\n    ${String(e.message || e).split('\n').join('\n    ')}`);
  } finally {
    await ctx.close();
  }
}

const af = (page, fn, arg) => page.evaluate(fn, arg);
const state = (page) =>
  af(page, () => {
    const e = window.__af.engine();
    const r = window.__af.rec();
    return {
      correct: e.correct,
      aura: e.aura,
      level: window.__af.world.aura.level,
      seasons: r?.seasons.length ?? 0,
      subs: e.submissions.length,
      farm: window.__af.world.state.n,
      season: window.__af.world.season,
      prompt: document.querySelector('.prompt')?.textContent ?? '',
      timer: document.querySelector('.timer')?.textContent ?? '',
      focused: document.activeElement?.classList.contains('answer-input') ?? false,
      answers: e.rounds.map((x) => x.category.answers.map((a) => a.name)),
      prompts: e.rounds.map((x) => x.category.prompt),
    };
  });

/** A day whose Fall question is closed (complete list) or open (list + checker). */
async function dayWithFall(page, mode) {
  await page.goto(URL);
  return af(page, (m) => {
    for (let d = window.__af.today() + 1; d < window.__af.today() + 60; d++) if (window.__af.modes(d)[0] === m) return d;
    throw new Error(`no ${m} day`);
  }, mode);
}
async function start(page, url = URL) {
  await page.goto(url);
  await page.waitForTimeout(800);
  await page.click('.btn-primary');
  await page.waitForFunction(() => document.querySelector('.hud-play'), null, { timeout: 10000 });
}
async function submit(page, text) {
  const input = page.locator('.answer-input');
  await input.fill(text);
  await input.press('Enter');
}
async function expireSeason(page) {
  await af(page, () => {
    const r = window.__af.rec();
    r.seasons[r.seasons.length - 1].startedAt -= 31000;
  });
}
async function waitPlay(page, seasonCount) {
  await page.waitForFunction((n) => window.__af.rec().seasons.length === n && document.querySelector('.hud-play'), seasonCount, { timeout: 8000 });
}

console.log('AuraFarm e2e');

await test('four seasons run in order with fresh timers; transitions cost no play time', async (page) => {
  await start(page);
  let s = await state(page);
  assert.equal(s.season, 'fall');
  assert.equal(s.prompt, s.prompts[0]);
  assert.equal(s.timer, '30');
  assert.ok(s.focused, 'input focused at season start');
  const order = ['fall', 'winter', 'spring', 'summer'];
  for (let k = 0; k < 4; k++) {
    s = await state(page);
    assert.equal(s.season, order[k]);
    assert.equal(s.prompt, s.prompts[k], `season ${k} prompt`);
    // Season starts only after the transition finishes, with a full 30 s.
    const t0 = await af(page, () => Date.now() - window.__af.rec().seasons.at(-1).startedAt);
    assert.ok(t0 < 1500, `season ${k} timer started late or early (${t0}ms)`);
    await submit(page, s.answers[k][0]);
    await expireSeason(page);
    if (k < 3) await waitPlay(page, k + 2);
  }
  await page.waitForSelector('.results', { timeout: 6000 });
  s = await state(page);
  assert.equal(s.correct, 4);
  assert.equal(s.farm, 4, 'farm persisted across seasons');
  assert.equal(s.season, 'summer', 'ends in Summer');
});

await test('scoring, duplicates (incl. aliases), wrong answers, focus and rapid entry', async (page) => {
  await start(page);
  const s0 = await state(page);
  const list = s0.answers[0];
  // Rapid-fire: no waits between submissions.
  for (const a of list.slice(0, 5)) await submit(page, a);
  let s = await state(page);
  assert.equal(s.correct, 5);
  assert.equal(s.aura, 500);
  assert.equal(s.farm, 5, 'every answer grows the farm');
  assert.equal(s.level, 0, 'no rank aura while playing');
  await submit(page, list[0].toUpperCase());
  await submit(page, 'zzzzqqq');
  s = await state(page);
  assert.equal(s.correct, 5, 'duplicate/unknown award nothing');
  assert.ok(s.focused, 'input keeps focus');
  assert.equal(await page.inputValue('.answer-input'), '', 'input cleared');
  const fb = await page.textContent('.feedback');
  assert.match(fb, /Not recognized/);
});

await test('answers after the deadline are not scored', async (page) => {
  await start(page);
  const s0 = await state(page);
  await af(page, () => { window.__af.rec().seasons.at(-1).startedAt -= 30500; });
  await submit(page, s0.answers[0][0]);
  const s = await state(page);
  assert.equal(s.correct, 0);
});

await test('completing a closed category ends the season early', async (page) => {
  await start(page, `${URL}&day=${await dayWithFall(page, 'closed')}`);
  const s0 = await state(page);
  for (const a of s0.answers[0]) await submit(page, a);
  await page.waitForSelector('text=Category complete!');
  await waitPlay(page, 2);
  const s = await state(page);
  assert.equal(s.correct, s0.answers[0].length);
  assert.equal(s.season, 'winter');
});

await test('mid-season reload resumes the same timer; daily cannot be replayed', async (page) => {
  await start(page);
  const s0 = await state(page);
  await submit(page, s0.answers[0][0]);
  await af(page, () => { window.__af.rec().seasons.at(-1).startedAt -= 12000; localStorage.setItem(`aurafarm:v2:day:${window.__af.rec().day}`, JSON.stringify(window.__af.rec())); });
  await page.reload();
  await page.waitForSelector('.hud-play');
  let s = await state(page);
  assert.equal(s.correct, 1, 'answers restored');
  const secs = Number(s.timer);
  assert.ok(secs <= 18 && secs >= 14, `timer resumed at ${s.timer}`);
  // Finish the remaining seasons.
  for (let k = 0; k < 4; k++) {
    await expireSeason(page);
    if (k < 3) await waitPlay(page, k + 2);
  }
  await page.waitForSelector('.results', { timeout: 6000 });
  await page.reload();
  await page.waitForTimeout(800);
  assert.equal((await page.textContent('.btn-primary')).trim(), 'View Harvest');
  await page.click('.btn-primary');
  await page.waitForSelector('.results');
  assert.equal(await page.locator('.answer-input').count(), 0, 'no second attempt');
});

await test('share copies the picture and the result together', async (page) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://localhost:${PORT}` });
  await start(page);
  const s0 = await state(page);
  await submit(page, s0.answers[0][0]);
  for (let k = 0; k < 4; k++) {
    await expireSeason(page);
    if (k < 3) await waitPlay(page, k + 2);
  }
  await page.waitForSelector('.results', { timeout: 6000 });
  await page.click('text=Share Harvest');
  await page.waitForSelector('.share-modal img', { timeout: 10000 });
  assert.match(await page.textContent('.share-status'), /Picture and result copied/);
  const types = await af(page, async () => {
    const items = await navigator.clipboard.read();
    const out = {};
    for (const t of items[0].types) out[t] = t === 'text/plain' ? await (await items[0].getType(t)).text() : (await items[0].getType(t)).size;
    return out;
  });
  assert.ok(types['image/png'] > 10000, 'image on clipboard');
  assert.match(types['text/plain'], /AuraFarm · Daily Harvest #\d+/);
  assert.doesNotMatch(types['text/plain'], /claude|artifact/i);
});

await test('reload between seasons offers Continue and the next season', async (page) => {
  await start(page);
  await expireSeason(page);
  await waitPlay(page, 2);
  await expireSeason(page);
  // Reload during the transition into Spring: Winter is over, Spring not yet started.
  await page.waitForTimeout(150);
  await page.reload();
  await page.waitForTimeout(800);
  const label = (await page.textContent('.btn-primary')).trim();
  if (label.startsWith('Continue')) {
    assert.equal(label, 'Continue · Spring');
    await page.click('.btn-primary');
    await waitPlay(page, 3);
  } else {
    // The reload landed after Spring began: it must resume, not restart.
    await page.waitForSelector('.hud-play');
  }
  const s = await state(page);
  assert.equal(s.season, 'spring');
});

await test('mute and settings persist', async (page) => {
  await page.goto(URL);
  await page.click('[aria-label="Settings"]');
  await page.click('text=Sound effects');
  await page.keyboard.press('Escape');
  await page.click('[aria-label="Mute sound"]');
  await page.reload();
  await page.waitForTimeout(500);
  assert.equal(await page.getAttribute('.corner .icon-btn', 'aria-pressed'), 'true');
  const prefs = await af(page, () => JSON.parse(localStorage.getItem('aurafarm:v2:prefs')));
  assert.equal(prefs.muted, true);
  assert.equal(prefs.sfx, false);
});

await test('how to play opens and closes', async (page) => {
  await page.goto(URL);
  await page.click('text=How to Play');
  await page.waitForSelector('text=Name something that has a handle');
  assert.match(await page.locator('.howto-ranks').innerText(), /The Chosen One\s*99th and above[\s\S]*Aura Peasant\s*Below 10th[\s\S]*Aura Bankruptcy\s*Zero correct/);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.modal').count(), 0);
});

await test('mobile: input stays visible when the keyboard shrinks the viewport', async (page) => {
  await start(page);
  await page.setViewportSize({ width: 390, height: 420 });
  await page.waitForTimeout(400);
  const box = await page.locator('.answer-input').boundingBox();
  const prompt = await page.locator('.prompt').boundingBox();
  assert.ok(box && box.y + box.height <= 420, `input bottom ${box?.y + box?.height}`);
  assert.ok(prompt && prompt.y >= 0, 'prompt visible');
}, { ...devices['iPhone 13'] });

await test('reduced motion still plays and grows the farm', async (page) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page);
  const s0 = await state(page);
  await submit(page, s0.answers[0][0]);
  assert.equal((await state(page)).farm, 1);
});

/* ───────── open questions: unlisted answers go to the checker (mock: ?debug&validator=mock) ───────── */
const pendingState = (page) => af(page, () => {
  const e = window.__af.engine();
  return { correct: e.correct, pending: e.pending.size, answers: e.answers.map((a) => [a.name, a.season]) };
});

await test('open question: unlisted answer shows Checking…, play continues, then it counts', async (page) => {
  const d = await dayWithFall(page, 'open');
  await start(page, `${URL}&validator=mock&day=${d}`);
  await af(page, () => { window.__afValidator.delay = 1500; });
  const s0 = await state(page);
  await submit(page, 'Zorbulator');
  assert.match(await page.textContent('.feedback'), /Checking/);
  assert.equal((await pendingState(page)).pending, 1);
  assert.equal(await page.locator('.ap-checking').count(), 1, 'checking chip shown');
  // Input and timer are not blocked: a listed answer counts while the check runs.
  await submit(page, s0.answers[0][0]);
  assert.equal((await state(page)).correct, 1);
  await page.waitForFunction(() => window.__af.engine().correct === 2, null, { timeout: 5000 });
  const p = await pendingState(page);
  assert.equal(p.pending, 0);
  assert.deepEqual(p.answers.find(([n]) => /zorbulator/i.test(n)), ['Zorbulator', 0]);
  assert.equal(await page.locator('.ap-checking').count(), 0, 'chip gone');
  // The same answer again, with a plural, is a duplicate.
  await submit(page, 'zorbulators');
  assert.match(await page.textContent('.feedback'), /Already/);
  // Gibberish is rejected by the checker and never counts.
  await submit(page, 'qwrtpsdfg');
  await page.waitForFunction(() => window.__af.engine().pending.size === 0, null, { timeout: 5000 });
  assert.equal((await state(page)).correct, 2);
});

await test('open question: a check still running at the end is settled before results, credited once', async (page) => {
  const d = await dayWithFall(page, 'open');
  await start(page, `${URL}&validator=mock&day=${d}`);
  await af(page, () => { window.__afValidator.delay = 2500; });
  await submit(page, 'Flimberwick');
  await expireSeason(page);
  // Winter starts while Fall's check is still running; the verdict lands in Fall.
  await waitPlay(page, 2);
  for (let k = 1; k < 4; k++) {
    await expireSeason(page);
    if (k < 3) await waitPlay(page, k + 2);
  }
  await page.waitForSelector('.results', { timeout: 10000 });
  const p = await pendingState(page);
  assert.equal(p.correct, 1);
  assert.deepEqual(p.answers, [['Flimberwick', 0]]);
  const rec = await af(page, () => window.__af.rec());
  assert.ok(rec.finishedAt, 'finished');
  await page.reload();
  await page.waitForTimeout(800);
  await page.click('.btn-primary');
  await page.waitForSelector('.results');
  assert.equal((await pendingState(page)).correct, 1, 'replay keeps the verdict');
});

await test('open question without a checker: unlisted answers are simply not recognized', async (page) => {
  const d = await dayWithFall(page, 'open');
  await start(page, `${URL}&validator=off&day=${d}`);
  await submit(page, 'Zorbulator');
  assert.match(await page.textContent('.feedback'), /Not recognized/);
  const p = await pendingState(page);
  assert.equal(p.pending, 0);
  assert.equal(p.correct, 0);
});

/* ───────── daily comparison (mock statistics server: ?debug&stats=mock) ───────── */
const MOCK = `http://localhost:${PORT}/?debug&stats=mock`;
/** Today's Daily Harvest number: days since 2026-12-01, rolling over at midnight New York time. */
const today = () => {
  const ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return Math.round((Date.parse(`${ymd}T00:00:00Z`) - Date.UTC(2026, 11, 1)) / 86400000) + 1;
};
/** Seed other players' scores (and optionally other days) before the page first loads. */
async function seed(page, scores, extra = {}) {
  await page.addInitScript(([sc, ex, day]) => {
    if (location.protocol !== 'http:' || sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const rows = (list, tag) => Object.fromEntries(list.map((c, i) => [`${tag}${i}`, { correct: c, resultId: `${tag}${i}` }]));
    const db = { [`d${day}`]: rows(sc, 'p') };
    for (const [k, v] of Object.entries(ex)) db[k] = rows(v, 'x');
    localStorage.setItem('aurafarm:v2:mock-stats', JSON.stringify(db));
  }, [scores, extra, today()]);
}
/** Play a whole game scoring `n` (≤ the Fall category's size) and wait for the results. */
async function finishWith(page, n, url = MOCK) {
  await page.goto(url);
  await page.waitForTimeout(800);
  await page.click('.btn-primary');
  await page.waitForFunction(() => document.querySelector('.hud-play'), null, { timeout: 10000 });
  const s0 = await state(page);
  for (const a of s0.answers[0].slice(0, n)) await submit(page, a);
  await page.waitForFunction((k) => window.__af.engine().correct === k, n);
  for (let k = 0; k < 4; k++) {
    await expireSeason(page);
    if (k < 3) await waitPlay(page, k + 2);
  }
  await page.waitForSelector('.results', { timeout: 6000 });
}
const cmpText = (page) => page.locator('.compare').innerText();
const storedTotal = (page) => af(page, (d) => Object.keys(JSON.parse(localStorage.getItem('aurafarm:v2:mock-stats'))[`d${d}`] ?? {}).length, today());

await test('stats: first farmer of the day', async (page) => {
  await seed(page, []);
  await finishWith(page, 3);
  await page.waitForSelector('.cmp-headline');
  await page.waitForFunction(() => /first farmer/.test(document.querySelector('.compare').innerText), null, { timeout: 8000 });
  const t = await cmpText(page);
  assert.match(t, /You’re the first farmer to finish today’s harvest!/);
  assert.match(t, /Your competitive rank is pending until other farmers finish\./);
  assert.doesNotMatch(t, /percentile\./i);
  assert.equal(await page.locator('.results-rank').innerText(), 'Rank pending');
  assert.equal(await page.locator('.cmp-bar').count(), 0, 'no chart with nothing to compare');
  assert.equal(await page.locator('.ladder .rung-now').count(), 0, 'no rank on the ladder while pending');
  assert.equal(await page.locator('.ladder-cap').innerText(), 'RANK PENDING');
  assert.equal(await af(page, () => window.__af.world.aura.level), 0, 'no rank aura while pending');
  assert.equal(await storedTotal(page), 1, 'result stored once');
});

await test('stats: percentile counts half of the ties; bins by rank; the rank changes the aura, not the farm', async (page) => {
  // Player scores 7. Others: 0, 3, 7 (tie), 7 (tie), 12, 44 → (2 lower + ½ × 2 ties) / 6 = 50th → Aura Merchant.
  await seed(page, [0, 3, 7, 7, 12, 44]);
  await finishWith(page, 7);
  await page.waitForSelector('.cmp-headline');
  const t = await cmpText(page);
  assert.match(t, /You finished in the 50th percentile\./, t);
  assert.doesNotMatch(t, /Ranked against|provisional|Small samples|would reach|zero correct/i);
  assert.equal(await page.locator('.results-rank').innerText(), 'Aura Merchant');
  assert.doesNotMatch(await page.locator('.results-stats').innerText(), /percentile/);
  assert.equal(await page.locator('.results-status').count(), 0);
  const farmBefore = await af(page, () => JSON.stringify(window.__af.world.state));
  await page.waitForFunction(() => window.__af.world.aura.level === 4, null, { timeout: 5000 });
  assert.equal(await af(page, () => JSON.stringify(window.__af.world.state)), farmBefore, 'the rank changes the aura, not the farm');
  assert.equal(await af(page, () => window.__af.world.state.market), false, 'no buildings from the rank');
  const mine = page.locator('.cmp-bar.mine');
  assert.equal(await mine.count(), 1);
  assert.equal(await page.locator('.cmp-bar').nth(4).evaluate((e) => e.classList.contains('mine')), true, 'Merchant bin is the player’s');
  assert.match(await mine.innerText(), /YOU/);
  // 0 → Bankruptcy, 3 → Apprentice, 7×3 → Merchant, 12 → Lord, 44 → The Chosen One.
  const empty = await page.locator('.cmp-bar').evaluateAll((els) => els.map((e) => e.classList.contains('empty')));
  assert.deepEqual(empty, [false, true, false, true, false, false, true, true, false]);
  // Tooltip on hover; the player's bar stays highlighted.
  await page.locator('.cmp-bar').nth(8).hover();
  const tip = await page.locator('.cmp-tip').innerText();
  assert.match(tip, /The Chosen One/);
  assert.match(tip, /99th percentile and above/);
  assert.match(tip, /14% of today’s farmers/);
  assert.doesNotMatch(tip, /player|correct today/);
  assert.equal(await mine.count(), 1);
  // Secondary row: average of 0,3,7,7,7,12,44 = 11.4 → 11; sample size 7.
  assert.match(t, /\b11\s*Daily average/);
  assert.match(t, /\b7\s*Farmers so far/);
});

await test('playing shows aura only; the rank ladder appears with the results', async (page) => {
  await seed(page, [0, 1, 1, 2, 2, 2, 3, 9, 9, 30]);
  await page.goto(MOCK);
  await page.waitForTimeout(800);
  await page.click('.btn-primary');
  await page.waitForFunction(() => document.querySelector('.hud-play'), null, { timeout: 10000 });
  const s0 = await state(page);
  for (const a of s0.answers[0].slice(0, 4)) await submit(page, a);
  await page.waitForFunction(() => window.__af.engine().correct === 4);
  assert.equal(await page.locator('.aura-label').innerText(), 'Aura');
  assert.match(await page.locator('.tb-aura').innerText(), /400\s*Aura/);
  assert.equal(await page.locator('.ladder').count(), 0, 'no ladder while playing');
  assert.equal((await state(page)).level, 0, 'the rank aura appears only at the end');
  for (let k = 0; k < 4; k++) {
    await expireSeason(page);
    if (k < 3) await waitPlay(page, k + 2);
  }
  await page.waitForSelector('.results', { timeout: 6000 });
  // 4 correct: 7 of 10 lower → 70th → Aura Lord.
  await page.waitForFunction(() => /Aura Lord/.test(document.querySelector('.ladder .rung-now')?.innerText ?? ''), null, { timeout: 8000 });
  assert.equal(await page.locator('.ladder .rung-past').count(), 5, 'the five ranks below are named');
  assert.equal(await page.locator('.ladder .rung-name').count(), 9, 'every rank is named, the ones above greyed out');
  assert.match(await page.locator('.ladder').getAttribute('aria-label'), /Rank 6 of 9: Aura Lord/);
  assert.equal(await page.locator('.ladder-cap').innerText(), '3 ABOVE');
});

await test('stats: refresh and revisit never double-count; other days stay separate', async (page) => {
  await seed(page, [1, 2, 9], { [`d${today() - 1}`]: [5, 5, 5, 5, 5, 5, 5, 5] });
  await finishWith(page, 4);
  await page.waitForSelector('.cmp-headline');
  assert.match(await cmpText(page), /\b4\s*Farmers so far/);
  await page.reload();
  await page.waitForTimeout(800);
  await page.click('text=View Harvest');
  await page.waitForSelector('.cmp-headline', { timeout: 8000 });
  assert.match(await cmpText(page), /\b4\s*Farmers so far/);
  assert.match(await cmpText(page), /You finished in the 66th percentile/);
  await page.goto('about:blank');
  await page.goto(MOCK);
  await page.waitForTimeout(800);
  await page.click('text=View Harvest');
  await page.waitForSelector('.cmp-headline', { timeout: 8000 });
  assert.equal(await storedTotal(page), 4);
  assert.equal(await af(page, () => window.__afStats.submits), 0, 'a sent result is not sent again');
});

await test('stats: live update when more farmers finish', async (page) => {
  await seed(page, [10]);
  await finishWith(page, 5);
  await page.waitForSelector('.cmp-headline');
  assert.match(await cmpText(page), /You finished in the 0th percentile/);
  assert.equal(await page.locator('.results-rank').innerText(), 'Aura Peasant');
  assert.match(await page.locator('.cmp-live').innerText(), /^Live$/);
  await af(page, (d) => { window.__afStats.add(`d${d}`, 1); window.__afStats.add(`d${d}`, 2); }, today());
  // Coming back to the tab refreshes at once (the 45 s poll does the same while it stays open).
  await af(page, () => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForFunction(() => /\b4\s*Farmers so far/.test(document.querySelector('.compare').innerText), null, { timeout: 5000 });
  assert.match(await cmpText(page), /You finished in the 66th percentile/);
  // Ranks move with the percentile while provisional, and the aura follows.
  assert.equal(await page.locator('.results-rank').innerText(), 'Aura Merchant');
  await page.waitForFunction(() => window.__af.world.aura.level === 4, null, { timeout: 5000 });
});

await test('stats: backend failure shows a notice, keeps the result and sends it when back online', async (page) => {
  await seed(page, [3, 30]);
  await page.addInitScript(() => sessionStorage.getItem('failed') || (sessionStorage.setItem('failed', '1'), localStorage.setItem('aurafarm:v2:mock-fail', '1')));
  await finishWith(page, 6);
  await page.waitForFunction(() => /temporarily unavailable/.test(document.querySelector('.compare')?.innerText ?? ''), null, { timeout: 25000 });
  assert.equal(await page.locator('.cmp-chart').count(), 0, 'no invented chart');
  assert.equal(await af(page, () => JSON.parse(localStorage.getItem('aurafarm:v2:stats-queue')).length), 1, 'result kept locally');
  await af(page, () => {
    localStorage.removeItem('aurafarm:v2:mock-fail');
    window.__afStats.failing = false;
    window.dispatchEvent(new Event('online'));
  });
  await page.waitForSelector('.cmp-headline', { timeout: 8000 });
  assert.match(await cmpText(page), /You finished in the 50th percentile/);
  assert.equal(await storedTotal(page), 3);
  assert.equal(await af(page, () => JSON.parse(localStorage.getItem('aurafarm:v2:stats-queue')).length), 0);
});

await test('stats: no statistics service → honest notice, game unaffected', async (page) => {
  await finishWith(page, 2, `http://localhost:${PORT}/?debug&stats=off`);
  await page.waitForFunction(() => /temporarily unavailable/.test(document.querySelector('.compare')?.innerText ?? ''), null, { timeout: 15000 });
  assert.equal(await page.locator('.cmp-chart').count(), 0);
  assert.equal(await page.locator('.results-rank').innerText(), 'Rank unavailable');
});

await test('stats: zero correct is Aura Bankruptcy even without statistics', async (page) => {
  await finishWith(page, 0, `http://localhost:${PORT}/?debug&stats=off`);
  await page.waitForFunction(() => document.querySelector('.results-rank')?.textContent === 'Aura Bankruptcy', null, { timeout: 15000 });
});

await test('stats: share text and image carry the comparison, never the categories', async (page) => {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://localhost:${PORT}` });
  await seed(page, [0, 1, 2, 9]);
  await finishWith(page, 5);
  await page.waitForSelector('.cmp-headline');
  const prompts = (await state(page)).prompts;
  await page.click('text=Share Harvest');
  await page.waitForSelector('.share-modal img', { timeout: 10000 });
  const text = await af(page, async () => (await (await navigator.clipboard.read())[0].getType('text/plain')).text());
  assert.match(text, /Aura Lord — 500 aura \(5 correct\)/);
  assert.match(text, /🌾 75th percentile$/m);
  for (const p of prompts) assert.ok(!text.includes(p), 'no category in share text');
  const size = await page.locator('.share-modal img').evaluate((img) => [img.naturalWidth, img.naturalHeight]);
  assert.deepEqual(size, [1080, 1350]);
});

await test('stats: mobile tap shows the tooltip', async (page) => {
  await seed(page, [0, 12, 22]);
  await finishWith(page, 6);
  await page.waitForSelector('.cmp-headline');
  if (await page.locator('.results.collapsed').count()) await page.locator('.sheet-handle').tap();
  await page.waitForTimeout(500);
  await page.locator('.cmp-bar').nth(3).scrollIntoViewIfNeeded();
  await page.locator('.cmp-bar').nth(3).tap();
  const tip = await page.locator('.cmp-tip').innerText();
  // 0 → Bankruptcy, 6 → Harvester (33rd), 12 → Merchant, 22 → The Chosen One.
  assert.match(tip, /Aura Harvester/);
  assert.match(tip, /25th–50th percentile/);
  assert.match(tip, /25% of today’s farmers/);
  await page.locator('.results-title').tap();
  assert.equal(await page.locator('.cmp-tip').count(), 0, 'tapping elsewhere closes it');
}, { ...devices['iPhone 13'] });

await test('stats: native share sheet gets the heading line once (no separate title)', async (page) => {
  await page.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = async (d) => { window.__shared = { title: d.title ?? null, text: d.text, files: d.files?.length ?? 0 }; };
  });
  await seed(page, [5]);
  await finishWith(page, 4);
  await page.waitForSelector('.cmp-headline');
  await page.click('text=Share Harvest');
  await page.waitForFunction(() => window.__shared, null, { timeout: 15000 });
  const sh = await af(page, () => window.__shared);
  assert.equal(sh.title, null);
  assert.equal(sh.files, 1, 'image attached');
  assert.equal(sh.text.match(/AuraFarm · Daily Harvest #\d+/g).length, 1, sh.text);
  assert.match(sh.text, /🌾 0th percentile$/m);
});

await browser.close();
server.kill();
console.log(failures ? `\n${failures} failed` : '\nall passed');
process.exit(failures ? 1 : 0);
