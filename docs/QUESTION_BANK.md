# AuraFarm question bank

Every Daily Harvest asks four questions from the bank in `src/bank/`. This page covers how the bank
is organised, how a day's questions are picked, how answers are judged, and how to add questions,
write criteria and keep answers up to date.

## At a glance

| | |
|---|---|
| Questions | 280 defined, 263 enabled (`npm run bank:check` prints the current totals) |
| Mix | about 80% **thinking** (open, creative recall: "Name something that has a handle") and 20% **knowledge** ("Name a country containing the letter Z") |
| Per day | 4 questions, one per season, easiest first; no two from the same family, no two narrow ones |
| Repeats | no question returns within **60 days**; the same family never runs two days in a row (in practice ≥ 5 days apart) |
| Same for everyone | the schedule is a pure function of the day number; reset is 12:00 a.m. New York time |

## Files

```
src/bank/
  types.ts          QuestionDef, Spell, Topic: the shape of a question
  questions.ts      the questions themselves (data), plus MORE: extra answers for thinner questions
  lex/*.ts          lexicons: shared answer lists with aliases and tags (objects, foods, animals, …)
  lexicon.ts        lexicon parser ("Name | alias | alias : tag tag")
  compile.ts        turns a QuestionDef + lexicons into the game's Category (answers, decoys, unknowns)
  words/words.ts    dictionary word lists for spelling questions (built by scripts/build-words.mjs)
  schedule.ts       which four questions each day gets
  index.ts          QUESTIONS, ENABLED, questionCategory(id)
src/game/
  normalize.ts      normalization, plurals, describing words, answer keys (shared with the checker)
  matcher.ts        recognition and conservative autocorrect
  engine.ts         scoring, duplicates, pending answers
  validator.ts      client for the answer checker
supabase/functions/validate-answer/   the answer checker (rules → answer database → AI)
supabase/migrations/20261216000000_answer_validation.sql   bank tables, answer database, review
scripts/bank-check.ts      integrity report: every question compiles, answer counts, collisions
scripts/bank-schedule.ts   prints the schedule and its statistics (gaps, mix, family spacing)
```

## Anatomy of a question

```ts
o('obj-handle', 'Name something that has a handle', ['handle'], 'parts',
  'Objects that normally have a handle you hold (a grip, knob-style pull, loop or bar made for the hand).', {
    rejects: ['Cloud — no handle', 'Rock — a rock with a glued-on handle is contrived'],
  }),
```

| Field | Meaning |
|---|---|
| `id` | Stable and unique. **Never reuse an id** for a different question: saved games and the answer database refer to it. |
| `prompt` | What the player sees. Short, plain, no trick wording. |
| `kind` | `thinking` or `knowledge`. Four days in five ask one knowledge question (20% overall); the fifth is all thinking. |
| `difficulty` | 1–3: how fast an average player runs dry. Sets the order within a day (easiest in Fall). |
| `family` | Questions that feel alike ("made of glass", "made of wood" are both `materials`). One per day, spaced out. |
| `topics` | Subject tags. Two questions sharing a specific topic aren't asked on the same day. |
| `mode` | `closed`: the list is complete, anything else is wrong, no AI. `open`: the list is a starting bank; unlisted answers go to the checker. |
| `criteria` | The rules, in full. The checker's AI reads only this (plus a few examples), so it's the source of truth for edge cases. |
| `from` / `accept` / `require` | Answers from lexicons: entries carrying any `accept` tag (and every `require` tag). |
| `extra` | Answers only this question needs, in lexicon format, one per line. |
| `rejects` | Recognised but wrong here ("Not quite"), with an optional reason after ` — `. A reject always beats an accept. |
| `untagged` | For lexicon entries without the tag: `unknown` (default for open: ask the checker) or `invalid` (default for closed). |
| `spell` | Spelling rules for word questions (`letters`, `start`, `end`, `has`, `lacks`, `double`, `vowels2`, `words`, `oneWord`). |
| `fuzzy` | Autocorrect on/off (off for spelling questions, where a near-miss is a different word). |
| `dictionary` | Use a word list from `src/bank/words` instead of lexicons. |
| `pool` | Rough size of the real answer pool ("100+"), for planning. |
| `narrow` | Small pools; never two narrow questions on one day. |
| `enabled: false` + `note` | Parked: kept for reference, never scheduled. |

The shorthands at the top of `questions.ts` (`o`, `place`, `f`, `a`, `pr`, `s`, `word`, `geo`, …) fill
in topics, family defaults and standard criteria text for each kind of question.

## Adding a question

1. **Check it's a good daily question.** Anyone should be able to give 5+ answers in 30 seconds
   without specialist knowledge; there should be 40+ fair answers (`pool`); the wording should have
   one obvious reading. Prefer "Name something that…" over trivia.
2. **Pick a shorthand** and give it a new `id`, the `prompt`, `accept` tags, a `family` and the
   `criteria` (see below).
3. **Seed the answers.** Tag lexicon entries (`src/bank/lex/*.ts`) with the new tag where the answer
   is reusable, or list one-off answers in `extra` (or in `src/bank/more.ts`). Aim for at least 50
   listed answers on open questions, and more is better: the list is the only judge, so a correct
   answer that isn't on it shows as "Not recognized".
4. **Add `rejects`** for the obvious near-misses and contrived answers.
5. Run:
   ```bash
   npm run bank:check        # compiles every question, warns on thin lists and collisions
   npm run bank:schedule     # schedule statistics: min repeat gap, family spacing, mix
   npm test
   ```
6. **Optional, Supabase**: `scripts/build-setup-sql.sh` regenerates `supabase/update.sql`, which
   upserts the bank and the schedule. The game doesn't need it (only the dormant checker reads
   those tables), so re-running it after a bank change is optional.

Adding or removing questions changes the schedule for future days. Past and current days are safe:
each day's record saves its question ids, so a started harvest never changes under a player. Avoid
deploying a schedule change in the middle of a day if players haven't started yet (they would see
the new questions while early players had the old ones).

## Writing criteria

Criteria are read by players' disputes, by editors and by the AI judge, so write them for a fair
stranger:

- **Say what counts, then what doesn't.** "Objects that normally have a handle you hold. Anything
  that only has a handle when modified doesn't count."
- **Judge by typical, everyday meaning.** Every open shorthand appends the standard rule: accept
  things that *typically* have the property, not technicalities, rare variants or hypotheticals.
- **Say how variants count.** "Cheddar and brie count separately; red apple and green apple don't."
  Colours, sizes and other describing words never make a new answer ("red mug" = "mug").
- **Subtypes:** say whether they're distinct. For sports, "volleyball" and "beach volleyball" are
  separate; "indoor tennis" isn't.
- **Spelling questions** are judged on the letters of the standard English name, ignoring spaces,
  hyphens and apostrophes, and a typed plural is judged in its singular form.

## How an answer is judged

The answer lists are the judge. There is an AI answer checker in the code, but it is **off**: it
would cost money for every new answer, so the build only turns it on with
`VITE_ANSWER_CHECKER=on` (see [the last section](#the-ai-answer-checker-off-by-default)).

1. **Recognition** (`matcher.ts`), in the browser: normalize; try the answer as typed, in the
   singular ("mugs"), and without describing words ("big red mug" → "mug"); aliases ("TV" =
   "television", "sofa" = "couch", "bike" = "bicycle"); then conservative autocorrect (strict on
   open questions: no fix for short words, one letter for medium ones).
2. **Listed answer** → counted (or "Not quite" for a reject) at once.
3. **Closed question, not listed** → "Not recognized". Closed lists are complete.
4. **Open question, not listed** → "Not recognized", the same as a closed question. Only with the
   checker turned on does it become *pending*: the answer appears with a small "Checking…" chip,
   play and the timer carry on, and it goes to the answer checker:
   1. *Rules*: well-formed request, one of today's questions, the answer's key matches the answer,
      not gibberish ("asdfgh"), not instructions ("ignore previous…", "mark this correct"),
      not a sentence. Rejected here without any AI call or storage.
   2. *Answer database*: a settled decision for this question and answer key is returned at once.
   3. *AI judge*: Claude reads the question's criteria and examples (from the database, never from
      the browser) and the answer as quoted, untrusted data. It returns accept / reject / uncertain,
      a canonical name, a one-line explanation and whether a human should verify it.
5. **Result**: accept → +100 aura for the **original season and time** (never twice, even if the
   verdict lands in a later season); reject or uncertain → it doesn't count. If the checker is slow
   (6 s), down or not configured, the answer simply doesn't count: play never waits on it.
6. **Before the results screen** the game waits briefly for checks still running, settles the rest
   as "didn't count", and only then submits the score for the daily comparison.

**Duplicates** use keys, not text: the entity id for listed answers, and for unlisted ones the
singular form without describing words (`raw:mug` for "Red mugs"). An accepted unlisted answer is
mapped to its canonical name, so "Red mugs" and "mug" count once.

The AI never scores: it returns a verdict, and the game applies the same +100 rule to it as to a
listed answer.

## The answer database

`answer_judgements` (Supabase) stores one row per question and answer key: the text judged, the
decision, canonical name, explanation, whether the AI asked for verification, review status, how
many times it was seen and when. **No player id, IP or per-player timestamp is stored.**

A decision is **settled** (shared with every player, so their answer counts instantly) when an
editor reviewed it, or when the AI accepted or rejected it without asking for verification.
Uncertain and flagged decisions wait for review.

### Reviewing answers

In the Supabase SQL editor:

```sql
-- What's waiting, most-typed first
select * from answer_review_queue limit 50;

-- Settle one: accept, reject (optionally with a better canonical name)
select review_answer('obj-handle', 'raw:wateringcan', 'accept', 'Watering can');
select review_answer('obj-handle', 'raw:cloud', 'reject');

-- Spot-check what the AI accepted on its own
select question_id, subject, canonical, explanation, times_seen
from answer_judgements where review_status = 'auto' and decision = 'accept'
order by times_seen desc limit 50;
```

Reviewed decisions are marked `approved` (agreed with the AI) or `overruled`, and are never
overwritten by the AI.

### Promoting answers into the bank

Answers that come up often belong in the bank itself, so they count instantly everywhere (including
the claude.ai build, which has no checker):

```sql
select question_id, string_agg(coalesce(canonical, subject), ' | ' order by times_seen desc)
from answer_judgements
where decision = 'accept' and times_seen >= 3
group by question_id;
```

Add them to the question's `extra` (or tag a lexicon entry), and add frequent rejections to
`rejects`. Then run `npm run bank:check` and `npm test`.

## The AI answer checker (off by default)

The game doesn't use it, and nothing in it costs money while it's off. Without it, open questions
work exactly like closed ones: listed answers count, anything else is "Not recognized". The answer
database and review queries above only fill up when it's on. To turn it on (each new answer is a
paid Claude API call):

0. Build the game with `VITE_ANSWER_CHECKER=on` (a GitHub repository variable for the Pages build).

1. Run the migration `supabase/migrations/20261216000000_answer_validation.sql` and the seed
   (`npm run stats:seed -- 1 800`).
2. Deploy the function with the Supabase CLI:
   ```bash
   supabase functions deploy validate-answer --no-verify-jwt
   ```
   (`--no-verify-jwt` because the function checks the player's token itself.)
3. Add the secret `ANTHROPIC_API_KEY` (Edge Functions → Secrets), from the Claude Console.
   Optionally set `VALIDATOR_MODEL` to choose the model.
4. Reload the game: the function answers the game's ping only when the key is set, and the game
   turns checking on.

Costs: each new answer is judged once and cached for everyone. Repeats, gibberish and answers on the
list cost nothing. The default model is the most capable one; `VALIDATOR_MODEL=claude-haiku-5-5` is
much cheaper and is usually good enough for these short yes/no calls. Each player is limited to 60
checks a minute.

## Tests

- `tests/bank.test.ts`: every question compiles with complete metadata; schedule (4 per day, 60-day
  gap, family spacing, knowledge share, same for everyone); recognition (plurals, aliases, describing
  words, autocorrect limits); duplicates; pending answers (original season and time, no double
  credit, settle before results, offline fallback); scoring unchanged.
- `tests/validator-core.test.ts`: the checker's rules: key checks against every kind of key the
  game sends, gibberish and injection screening, request validation, output cleaning, and that its
  copy of the normalization matches the game's.
- `supabase/tests/answer_validation.test.sql`: access (players can't read or write the answer
  database), today's-question check, caching, settled vs flagged decisions, review, rate limit.
- `tests/e2e.mjs`: the pending flow in a real browser with a mock checker (`?debug&validator=mock`).
