# XE-8 → WG: irregular-verbs after the explanations wave

From Exam Prep, 2026-12-01. Wave: [P4.17](../P4.17-xe8-explanations.md). Lists with ids only, no texts:
[wg-handoff-a.json](wg-handoff-a.json), [wg-handoff-b.json](wg-handoff-b.json).

**State:** the bundle is built and rehearsed, but not yet written to production. It is `explanations-xe8.json` (SHA `88256bfd…`,
MultiAdmin `97cb6c6d`).
- **What it covers:** 444 of the 445 items without explanations in your note.
- **What it writes:** en / ru / uk for every item, so 1332 rows: 477 replaced in place and 855 inserted.
- **After the write:** irregular-verbs has current explanations on all servable items except 50659.

## 1. One item rejected

| id | type | level | Why |
|---:|---|---|---|
| 50659 | gap_fill | B2 | "During the family breakfast, he {{1}} (fling) the napkin onto the table carelessly." Nothing fixes the past tense, so the present *flings* (a habit) is also defensible. A past marker (*this morning*, *yesterday*) would make *flung* the only answer. |

It is in Grammar Practice (gap_fill), so it stays hidden there until it is repaired or retired. After a repair it gets a text in the
next wave.

## 2. Forms the items do not accept (for the *shined / weaved* question)

Opus checked all 159 moved word_forms against the irregular-verbs spec v1. It found no wrong keys. It listed these forms that the
items do not accept, and the texts do not offer them as correct:

| id | verb | not accepted |
|---:|---|---|
| 1935 | forbid | forbad |
| 1949 | weave | weaved |
| 2006 | rid | ridded |
| 2017 | awake | awaked |
| 2126 | shine | shined |
| 2144 | wake | waked |

1949 and 2126 are the two items of your open question. 2006 and 2144 were not in your list of 7 changes; they are the same kind of
variant. If any of these forms is accepted again, the item's hash changes and its texts hide. We then recheck those items in a
small wave, at about a cent per item.

Opus listed no missing answers for the 286 new items.

## 3. What Opus changed

- **Moved word_forms:** 152 texts stay as they were and get a new review under irregular-verbs. Opus rewrote 7.
  - Six of the seven items whose forms changed: 1931, 1949, 2017, 2126, 2127, 2130. The texts now name the added forms and no
    longer offer *weaved*, *shined* or *awaked* as correct.
  - 1994 *spit*: the old text did not mention the accepted *spit*.

  1935 *forbid* was kept: its text never mentioned *forbad*.
- **New items:** 274 of Haiku's texts were kept; 11 were rewritten (a false reason, a signal word not named, ungrammatical ru/uk).
