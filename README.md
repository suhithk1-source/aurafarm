# AuraFarm

A daily trivia game. Get through four 30-second seasons, list as many answers as you can, and watch a floating low-poly farm grow with every one.

**Fall → Winter → Spring → Summer.** Each season gives you one category and 30 seconds, and the categories get harder as the year goes on (Fall about 3/10, Winter 4/10, Spring 5/10, Summer 7/10). Every valid, unique answer is worth **+100 aura**. There are no penalties, answers can come in any order, and you can't go back to an earlier season. Everyone gets the same harvest each day, and each player gets one attempt.

```bash
npm install
```
```bash
npm run dev        # local dev server
```
```bash
npm run build      # type-check + production build into dist/
```
```bash
npm test           # unit tests (data integrity, recognition, engine, ranks, schedule)
```
```bash
npm run e2e        # browser tests against the production build (run build first)
```
```bash
npm run test:sql   # Supabase migration + its tests on a local Postgres (see Statistics)
```

## Project layout

```
src/
  config.ts              timing, scoring, rank thresholds, matcher thresholds, epoch
  data/                  answer sets
    pools.ts             shared entity pools (countries + continents, states, presidents, NFL/NBA/MLB/NHL teams)
    categories/*.ts      102 categories with aliases, decoys, sources, snapshot dates
    harvests.ts          category registry, difficulty tiers, the 7 original harvests
  bank/                  the question bank (from Harvest #16): questions, lexicons, compiler, scheduler
  game/
    normalize.ts         text normalization, plurals, describing words, answer keys
    matcher.ts           entity resolution and conservative autocorrect
    engine.ts            season rounds, duplicates, pending answers, scoring, replay
    validator.ts         client for the answer checker (Supabase Edge Function)
    daily.ts             day number, reset time (midnight New York), harvest schedule
    growth.ts            what each correct answer adds to the farm
    storage.ts           localStorage persistence (records, history, prefs)
  stats/
    types.ts             shared result / snapshot shapes, scoring version
    compute.ts           percentile, nine rank bins, whole-number shares
    validate.ts          result checks (also enforced server-side)
    client.ts            backend selection, anonymous player id, offline queue
    artifactDb.ts        backend: the claude.ai artifact database
    supabase.ts          backend: Supabase (anonymous auth + two RPCs)
    memory.ts            backend: in-memory mock for tests (?debug&stats=mock)
  scene/
    World.ts             Three.js renderer: island, Aura Tree, buildings, weather, camera
    models.ts            low-poly geometry and material helpers
    palette.ts           seasonal palettes and blending
  audio/audio.ts         procedural music, ambience and sound effects (Web Audio)
  ui/                    landing, HUD, season cards, results, comparison, share, settings
  App.tsx                game flow (phases, timers, restore)
supabase/
  migrations/*.sql       tables, indexes, access policies, submit/stats functions, answer database
  functions/validate-answer/   the answer checker: rules → answer database → AI judge
  tests/                 auth stub + SQL behaviour tests
scripts/
  stats-seed.ts          prints SQL for scoring rules, the schedule and the question bank
  bank-check.ts          question bank integrity report (npm run bank:check)
  bank-schedule.ts       schedule preview and spacing statistics (npm run bank:schedule)
  test-sql.sh            runs the migration and SQL tests on a scratch database
tests/
  game.test.ts           vitest unit tests
  stats.test.ts          statistics: percentile, bins, validation, backends, queue
  e2e.mjs                Playwright end-to-end checks
docs/QUESTION_BANK.md    how questions are picked and judged; adding questions; reviewing answers
docs/ANSWER_SETS.md      the original categories (Harvests #1–15), answer counts and sources
```

## Gameplay rules

| | |
|---|---|
| Seasons | 4, always Fall → Winter → Spring → Summer |
| Time | 30 s per season (`SEASON_MS`). The descent, intro and season transitions don't count. |
| Scoring | +100 aura per valid, unique answer (`AURA_PER_ANSWER`) |
| Wrong answers | no penalty |
| Early finish | naming every answer ends the season early |
| Duplicates | detected by entity, so "USA", "United States" and "America" are the same answer |
| Attempts | one per day. Afterwards the landing page shows **View Harvest**. |

Feedback for each submission:

- **+100 · Correct**: the answer is shown with its canonical name. If it was autocorrected, the correction is shown ("Interstellar ✓").
- **Not quite**: a real, recognized entity that doesn't fit the category (e.g. "Napoleon Dynamite" for DiCaprio films).
- **Already answered**: the same entity was already accepted this season.
- **Not recognized**: nothing matched with enough confidence, or the input is ambiguous (e.g. "Korea").
- **Checking…**: on open questions, an answer that isn't on the list yet goes to the answer checker while play continues. If it's accepted it counts for the season and moment it was typed; otherwise it doesn't count. See [docs/QUESTION_BANK.md](docs/QUESTION_BANK.md).

The game shows no hints and no count of remaining answers. After the harvest, the review shows the full list for each season.

## Daily harvests

- `daily.ts` computes the day number from `EPOCH_UTC` (2026-12-01 = Harvest #1). Every player rolls over at **12:00 a.m. New York time** (Eastern, daylight saving included), which keeps everyone on the same puzzle.
- **From Harvest #16** the four questions come from the question bank (`src/bank`): about 80% open "thinking" prompts anyone can attempt ("Name something that has a handle") and 20% knowledge prompts. No question returns within 60 days, no two questions on a day share a family or subject, and question types rotate across seasons. Full details, and how to add questions: **[docs/QUESTION_BANK.md](docs/QUESTION_BANK.md)**.
- Harvests #1–15 used the earlier tiered category schedule (below), kept so old records replay exactly.
- The day's four question ids are saved with its record, so a started harvest never changes under a player. Records from the earlier 7-harvest rotation (`LEGACY_HARVESTS`, h01–h07) still load.
- Questions map to seasons in order: index 0 is Fall, 1 is Winter, 2 is Spring and 3 is Summer.

### Original categories (Harvests #1–15)

`TIERS` (in `harvests.ts`) splits the 102 original categories into four difficulty tiers, one per season, one category from each per day. Several of them live on in the bank as knowledge questions.

### Adding a category (legacy)

1. Add a `Category` to the relevant file in `src/data/categories/`:
   - `id`, `prompt` (the text the player sees) and `criteria` (the precise scope)
   - `answers`: entities, each with a canonical `name` and `aliases`
   - `decoys`: plausible wrong answers, so they read as "Not quite" instead of being autocorrected into a right answer
   - `sources` and a `snapshot` date
   - optionally `surnameAliases: true` for people, and `fanout` for one phrase that covers several answers (e.g. "Kill Bill")
2. Register it in `CATEGORIES` in `harvests.ts` and add its id to one tier in `TIERS`.
3. Run `npm test`. The data-integrity tests check that every category is well formed, every answer is recognized by its own name, no valid answer collides with a decoy, every tier id exists exactly once, and that the schedule keeps four domains per day and spaces out repeats.

Use `fromPool(POOL, ids, …)` in `build.ts` to reuse shared entities such as countries and teams, so they keep consistent aliases. For a one-off list, `list({...})` takes `[name, ...aliases]` rows.

### Answer sets

See **[docs/ANSWER_SETS.md](docs/ANSWER_SETS.md)** for every category, its answer count, snapshot date, sources and scope decisions. Categories that change over time (sports champions, filmographies, index members) are correct as of their snapshot date and need a manual update afterwards.

## Answer recognition

`matcher.ts` resolves the **entity** first, then checks whether it belongs to the category:

1. **Normalize**: lower-case, strip accents, punctuation and apostrophes. `&` and `+` become "and", and ♀/♂ become female/male.
2. **Variants**: try with and without a leading "the" or "a", st ↔ saint/street, mt ↔ mount, and drop "and". Variant matches rank below direct matches.
3. **Exact lookup** checks canonical names, aliases and (when enabled) unambiguous surnames. Decoys are indexed too.
4. **Fuzzy fallback** (only when there is no exact hit) uses Damerau-Levenshtein and Jaro-Winkler within the length-scaled limits in `config.ts › MATCHER`. Digits must match exactly ("Toy Story 3" ≠ "Toy Story 4"). The best candidate also has to beat the runner-up by a margin, otherwise the input counts as not recognized.
5. Ambiguous exact hits ("Korea", "George Bush") are rejected instead of guessed. If every candidate is a decoy, the answer counts as "Not quite".

The result is conservative: typos like "intersteller", "michael jordon" and "south koera" are corrected, while short or near-miss inputs are rejected.

Bank questions add: plurals ("mugs" → mug, "knives" → knife), describing words ("big red mug", "a pair of socks"), dictionary word lists for spelling questions, and stricter autocorrect on open questions. Answers an open question doesn't list go to the answer checker (see [docs/QUESTION_BANK.md](docs/QUESTION_BANK.md#how-an-answer-is-judged)).

## Ranks

Every **5 correct answers**, counted across all four seasons, raises your rank (`ANSWERS_PER_RANK` in `config.ts`; the thresholds are generated in `RANKS`). Aura per answer is unchanged at +100, so each rank is 500 aura.

| Correct | Aura | Rank |
|---|---|---|
| 0–4 | 0–400 | Aura Bankruptcy |
| 5–9 | 500–900 | Aura Peasant |
| 10–14 | 1,000–1,400 | Aura Apprentice |
| 15–19 | 1,500–1,900 | Aura Harvester |
| 20–24 | 2,000–2,400 | Aura Merchant |
| 25–29 | 2,500–2,900 | Aura Lord |
| 30–34 | 3,000–3,400 | Aura Emperor |
| 35–39 | 3,500–3,900 | Aura Messiah |
| 40+ | 4,000+ | The Chosen One |

The Chosen One is the last rank, but aura keeps counting until Summer ends.

A rank-up shows a banner, plays a chime, sends a gold shockwave across the island and brings that rank's major transformation. The ladder, top-bar rank, results panel and share card all read from the same `RANKS` table.

## Look & feel

- **Start**: there are no title cards. After the short camera descent, Fall starts straight away.
- **Rank ladder** (left): a column of boxes, one per rank. Every rank you have reached shows its name: passed ones are filled green, your current rank glows gold, and the box above fills as you approach it. Higher ranks stay as empty boxes with no names, and a small label says how many are left. On phones it shrinks to the boxes alone.
- **Submit ring**: a countdown ring around the submit arrow mirrors the season timer and turns red for the last 5 seconds.
- **Type**: display text (logo, prompts, timer, aura, rank names, the share card) uses **Fraunces** at weights 700–800, bundled through `@fontsource-variable/fraunces`, so it works offline. Body text uses Manrope.
- **HUD**:
  - Top bar: a season pill with a seasonal medallion and four progress steps, a ring timer that turns red and pulses in the last 5 seconds, and an aura pill with a gold orb and your rank.
  - Bottom panel: a soft card tinted by the season with the category tag, a found count, the prompt, and a pill-shaped input with a round submit button.
  - Feedback pops above the panel, and correct answers collect underneath as tinted chips.
- **Tab icon**: `public/favicon.svg` is a sapling with a gold aura ring, on the game's forest green. `apple-touch-icon.png` is the same icon at 180 px.

## The farm (3D)

The farm uses Three.js with an orthographic camera, flat-shaded Lambert materials and instancing for crops, grass and flowers.

- **Growth** (`growth.ts`): every correct answer adds or improves something, including answers 1–4 inside Aura Bankruptcy. Between ranks the changes are small: crop rows, orchard trees, grass, the pond, gold stages and growth spurts for the Aura Tree, and new stars. Every 5th answer is a rank-up, and only those bring the major transformations below. Past 40, each answer keeps growing the Aura Tree and lighting stars. All changes ease in on springs and have a pop-in animation.
- **Major transformations** (one per rank, building on each other):

  | Rank | Answers | What appears |
  |---|---|---|
  | Aura Peasant | 5 | a humble shack |
  | Aura Apprentice | 10 | the shack becomes a farmhouse with a stone path |
  | Aura Harvester | 15 | a windmill, and the first field turns to gold |
  | Aura Merchant | 20 | a striped market stall and a merchant's cart |
  | Aura Lord | 25 | the farmhouse becomes a stone keep with round towers, a gatehouse and flags; purple banners line the path |
  | Aura Emperor | 30 | a marble palace with a gold dome, twin gold-capped obelisks, a gold rim round the island and a gilded path; the island lifts off |
  | Aura Messiah | 35 | floating islets, a pillar of light onto the Aura Tree and gold orbs circling the island |
  | The Chosen One | 40 | a celestial citadel with a central spire, a crown floating over the Aura Tree and a turning rune halo round the island |

  Every rank-up also sends a gold shockwave across the island, stronger at higher ranks.
- **Aura Tree**: its height and canopy follow saturating curves. Its leaves start turning gold at 14 answers and are fully gold by Aura Lord (25). From there they glow, and it reaches a celestial glow with orbiting rings as you approach The Chosen One (40).
- **Seasons** (`palette.ts`) are separate from rank. Each season has a palette for sky, light, grass, foliage and water, plus weights for snow caps, blossom, falling leaves, snowflakes, pollen and fireflies. A season change blends everything over about 1 s.
- **Camera**: the opening descends from the sky. During play the view frames the farm around the HUD (insets come from the DOM). After the harvest you can drag to rotate and scroll or pinch to zoom.
- **Performance**: device pixel ratio is capped and resolution adapts when frames run slow. The Quality setting (High-quality graphics) sets the pixel-ratio cap, shadows and particle counts. With Reduce motion on (system setting or in-game), the descent, camera drift and pop-in animations are shortened or skipped.

## Audio

Everything is generated in `audio.ts` with no audio files:

- **Music**: a slow D-major progression with a pad and a lead voice per season (pluck in Fall, bell in Winter, piano in Spring, flute in Summer), through a delay "room".
- **Ambience**: wind, rustling, birds and an insect hum, crossfaded per season.
- **Sound effects**: correct (pitch rises with your streak), not quite, duplicate, rank up, season change, countdown ticks in the last 5 s, the descent and the harvest.

Audio starts only after the first user gesture and pauses while the tab is hidden. Mute, Music and Sound effects are separate settings and persist.

## Persistence & timing

- Each day stores one `DailyRecord` in localStorage (`aurafarm:v2:day:<n>`). It holds the start and end time of each season plus every submission with its timestamp. On load the engine replays the submissions, so the score is never stored on its own.
- Timers count down to a **deadline** (`startedAt + 30 s`), not with tick counting, so a background tab or slow device can't stretch a season. Submissions after the deadline are ignored.
- **Reloading during a season** resumes it with the real time left, so a reload doesn't restart the clock. **Reloading between seasons** shows "Continue · <Season>". **Reloading after finishing** shows View Harvest.
- History (streaks) and preferences live under `aurafarm:v2:*`. History and the mute setting from v1 carry over.

## Sharing

**Share Harvest** renders a 1080×1350 card: the logo, harvest number, a snapshot of your farm, rank, aura, correct count, per-season counts and, when statistics are available, a mini histogram with "Outgrew X% of today's farmers". It never shows categories or answers, so it can't spoil the puzzle. The image is rendered in the background as soon as results appear, and **the picture always travels with the result text**:

1. Where the Web Share API accepts files (most phones), the share sheet gets the image and the text together.
2. Otherwise the image and the text go onto the clipboard as one item, so pasting into a chat drops in the picture with the summary. If the browser only takes images, the picture alone is copied.
3. Either way a preview opens with **Save image**, **Copy text only** and a status line saying what was copied. In sandboxed frames where clipboard and downloads are blocked, press-and-hold or right-click on the preview to save it.

## Daily comparison & statistics

After the harvest, the results panel shows, in order: the rank and score, **"You outgrew X% of today's farmers"** with "Based on N completed harvests", a **Today's Harvest** histogram, then the season breakdown, review and Share.

**Percentile.** Based on total correct answers: `players with a strictly lower score ÷ other players × 100`. The player is excluded, and ties don't count as outgrown. It is rounded to a whole number, but never up to 100% unless every other player scored lower (99.9% shows as 99%), and never down to 0% if anyone scored lower.

**Histogram.** Nine bars, one per rank, built from `RANKS` in `config.ts` (so changing the thresholds updates the chart): 0–4, 5–9 … 35–39, 40+. Scores above 40 stay in The Chosen One's bar. Heights are the share of today's completed harvests. Empty bars still show as a stub, the player's bar is gold and labelled YOU, and the shares are rounded with largest remainder so they add up to 100. Hover, focus or tap a bar to see its rank, range, share and player count. A second tap or a tap elsewhere closes it. The bars grow once on load (not with reduced motion).

**Small samples.** With only the player: "You're the first farmer to finish today's harvest!" With fewer than 10 harvests, the real percentile plus "Results update as more farmers finish." There is no minimum sample and nothing is ever filled in or estimated. The secondary row (Your harvest, Daily average, Achieved your rank) and the rare-rank line ("Only 4% of today's farmers reached Aura Messiah", shown only with ≥10 harvests and ≤10% at the player's rank) come from the same numbers.

**Live.** Stats load when the results open (including on revisit and refresh), refresh every 45 s while the tab is visible, pause while it's hidden, refresh at once when it becomes visible again or the browser comes back online, and show "Live harvest statistics". If a refresh fails, the last real numbers stay on screen marked "Reconnecting…". With no numbers yet, the panel says "Gathering today's harvests…" and then, on failure, "Harvest statistics temporarily unavailable." Stats belong to the Daily Harvest the player played (`d<day>`), so they never roll into tomorrow's while the panel is open, and each day is counted separately.

**Share.** The text gains "🌾 Outgrew X% of today's farmers" (or "First farmer to finish today's harvest"). The card adds a mini histogram (shape only, no numbers) with the same line. The image is re-rendered in the background whenever the numbers change, so Share always uses the latest. Categories and answers are never included.

### What is stored

One row per player per Daily Harvest: a random result id, an anonymous player id, the harvest (`d15`) and its schedule key, total correct, aura, rank, the four season counts, completion time and `scoringVersion`. No names, emails, answers or categories. Only finished games are submitted. A finished game goes into a small localStorage queue (`aurafarm:v2:stats-queue`) and is sent at once. If that fails (offline, server down) it is retried on the next load, when the browser comes back online, and before every stats refresh. Retries reuse the same result id, and the server keeps one row per player and harvest, so nothing is counted twice.

### Backends

`src/stats/client.ts` picks one at start-up:

| Where it runs | Backend | Who is counted |
|---|---|---|
| Built with `VITE_SUPABASE_URL` + `VITE_SUPABASE_ANON_KEY` (any static host) | **Supabase**: anonymous sign-in, two Postgres functions | Everyone who finishes |
| Published as a claude.ai artifact (no Supabase env) | **Artifact database** (`claude.use("db")`) | See the note below |
| `?debug&stats=mock` | In-memory mock, exposed as `window.__afStats` | Tests only |
| None of the above, or `?debug&stats=off` | none: shows "temporarily unavailable" | — |

**claude.ai limitation, stated plainly.** Artifact pages can't reach outside servers, so on claude.ai the stats live in the artifact's own database. That platform lets the **owner and members of their organization** (Contributor and up) write. **Signed-in visitors from outside the organization** can read: they see the live histogram and their percentile with their own score merged in locally, but their result isn't added to the shared totals, and the panel says so. Signed-out visitors get no database at all and see "temporarily unavailable". For a public, everyone-counts leaderboard, deploy the static build with Supabase (below).

Artifact database layout: `stats/d<day>` → `{ entries: { <resultId>: correct }, updatedAt }`, holding random ids and scores only. Each viewer's own copy is under `data/users/<viewer>/d<day>`, which is private to them and makes submission idempotent. Writes to the shared document take a short cooperative lease so two finishers can't overwrite each other's entry. Declared rules: root `read: view, write: owner`; `stats` `read: view, write: interact`; `data/users/{self}` `write: interact`. One document per day holds roughly 5,000 results before the 256 KiB document limit.

### Supabase setup

1. **Create a project** at supabase.com. Under **Authentication → Sign In / Providers**, turn on **Allow anonymous sign-ins**. Also turn on the CAPTCHA option there if you expect abuse.
2. **Run the migration** `supabase/migrations/20261215000000_harvest_stats.sql`. Use the SQL editor, or link the CLI and run `supabase db push`. It creates:
   - `harvest_results`, with a unique (player_id, day) constraint, an index on (day, total_correct), and row-level security with no policies, so tables can't be read or written directly.
   - `daily_harvests` (schedule key, per-season answer counts, open/close times), `scoring_config` and `harvest_submit_attempts`.
   - `submit_harvest(p_result jsonb)` and `harvest_stats(p_harvest_id text)`. Both are `security definer` and callable only by signed-in (anonymous) users.
3. **Load the scoring rules and schedule**, and re-run whenever ranks, scoring, categories or tiers change (it upserts):
   ```bash
   npm run stats:seed -- 1 800 > seed.sql
   ```
   Run `seed.sql` in the SQL editor (or `psql "$DATABASE_URL" -f seed.sql`). The two numbers are the first and last day numbers (day 1 = 2026-12-01). Seed ahead of time: a day that isn't seeded rejects submissions.
4. **Build with the public keys** from **Project Settings → API**:
   ```bash
   VITE_SUPABASE_URL=https://<project>.supabase.co VITE_SUPABASE_ANON_KEY=<anon public key> npm run build
   ```
   Only the **anon** key goes in the build. Never put the `service_role` key in the frontend. `@supabase/supabase-js` is bundled but only used when these are set.
5. **Optional: the answer checker** for open questions. Run `supabase/migrations/20261216000000_answer_validation.sql`, deploy `supabase/functions/validate-answer` and add the `ANTHROPIC_API_KEY` secret. Steps and costs: [docs/QUESTION_BANK.md](docs/QUESTION_BANK.md#setting-up-the-answer-checker-optional). Without it, open questions count listed answers only.
6. **Deploy `dist/`** to any static host (Netlify, Vercel, Cloudflare Pages, GitHub Pages). Paths are relative, so a sub-path works.

Test the SQL locally (needs Postgres 14+ and a role that can create databases):
```bash
npm run test:sql
```

### Server-side checks (`submit_harvest`)

- Signed-in players only. One row per player per Daily Harvest: a repeat returns `exists` and changes nothing.
- The harvest must exist, its id must match the day, and the schedule key must match today's categories. It must be open (with a 3-day grace period for offline retries), and the completion time must fall inside that day.
- Season scores must be whole numbers, ≥ 0 and ≤ that category's number of valid answers. They must add up to the total. Aura must equal total × 100, the rank must match the total under the current `scoring_config`, and the scoring version must be current.
- At most 10 submission attempts per player per minute. Rejected attempts count too.
- `harvest_stats` returns aggregates only: counts per score and per rank, total, mean, and the caller's own below/equal/above/percentile. No ids or rows.

The client runs the same structural checks (`validate.ts`) before sending.

### Honest limits on cheating

The game runs in the browser, so the server can check that a result is **possible**, not that it was **earned**. Someone who scripts the API can submit any plausible score (e.g. a believable 38), and can mint new anonymous identities by clearing storage (rate limits and CAPTCHA only slow this down). Real prevention would need server-side game sessions: the server hands out the categories, timestamps each answer and scores it. That is a bigger change, and it would put answer checking on the server. The artifact database is weaker still: anyone who can write (owner and org members) could edit the shared document directly. It is meant for a trusted group.

## Limitations

- **The game is client-side.** Records live in localStorage, so a player can clear storage to replay. Shared statistics are validated for plausibility on the server but can't prove a score was earned (see *Honest limits on cheating*). There are no accounts.
- **Daily reset is 12:00 a.m. New York time**, which falls in the evening or night elsewhere (9 p.m. in Los Angeles, 5 a.m. in London).
- **Answer sets are snapshots** (see docs/ANSWER_SETS.md). Results after the snapshot date aren't included, e.g. the 2026 World Cup, 2026 Wimbledon, the 2025–26 NBA season, Dow changes after June 2025 and films after the dates listed.
- **Recognition is conservative.** Heavy misspellings or unusual nicknames may come back as not recognized rather than guessed.
- **Difficulty is hand-rated** (1–3 per question), not measured from play data.
- **Open questions need the checker to go beyond their lists.** Without it (including the claude.ai build), an unlisted but correct answer shows as not recognized. Each open question lists 40+ answers to keep that rare, and checked answers can be promoted into the bank.
- **The AI judge can be wrong.** Confident decisions are shared at once; editors can review and overrule any of them (docs/QUESTION_BANK.md › Reviewing answers).
- **WebGL is required.** Very old devices fall back to lower resolution but are not otherwise supported.
- **The earlier source wasn't available**, so V2 is a rewrite. It ports behaviour recovered from the v1 build: the daily epoch, matcher design, share flow and storage migration.
