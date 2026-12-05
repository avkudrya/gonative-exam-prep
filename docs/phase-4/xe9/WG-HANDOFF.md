# XE-9 → WG: explanations for the gptopup items 50805–50974

From Exam Prep, 2026-12-05. Wave: [P4.18](../P4.18-xe9-explanations.md). List with ids only, no texts: [wg-handoff.json](wg-handoff.json).

**State:** written to production on 2026-12-05. The bundle is `explanations-xe9.json` (SHA `580aa439…`, MultiAdmin `bfb25f95`).
- **What it covers:** 168 of the 170 items your bundle `bank-ai/gptopup` wrote. Before the write, the production scan (SELECT
  only, 2026-12-04 23:51 UTC) found no other grammar item without explanations.
- **What it wrote:** en / ru / uk for every item, so 504 new rows. Nothing was replaced.
- **After the write** (scan 2026-12-05 00:25 UTC): 20 190 of 20 192 grammar items have current explanations. Only 50825 and
  50953 have none.

## 1. Two items rejected

Both are `modal-obligation-advice` A2 with the key *must*. Nothing in the sentence marks a rule rather than advice, so *should*
fits as well.

| id | type | Sentence | Options |
|---:|---|---|---|
| 50825 | gap_choice | "At the football match, spectators {{1}} show their tickets to get into the stadium." | must, mustn't, don't have to, should |
| 50953 | multiple_choice | "In the exam, you ___ write your answers in blue or black pen only." | don't have to, should, mustn't, must |

A rule cue (*it's the law*, *the rules say*, *or you will not be let in*) would make *must* the only answer. Another fix is to
replace *should* with an option that is clearly wrong. Both items stay hidden in Grammar Practice until they are repaired or
retired. A repaired item gets its text in the next wave.

## 2. Grammar Practice counts after the write

Two cells are one below your README §7.5 forecast (checked in production after the write):

| Cell | Forecast | After XE-9 |
|---|---:|---:|
| `modal-obligation-advice/multiple_choice/A2` | 28 | 27 |
| `modal-obligation-advice/gap_choice/A2` | 23 | 22 |

The other nine cells get every published item. Opus listed no missing accepted answers.

## 3. For your next generation round

- Opus rewrote 7 of Haiku's 170 texts (4.1 %). No item keys changed.
- One item may be worth a look, although its key is correct: 50826 *"When we {{1}} (use) live in that house…"* → *used to*. The
  cue gives only *use*, and plain past (*When we lived…*) is the more natural sentence.
