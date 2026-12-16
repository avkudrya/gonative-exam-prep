#!/usr/bin/env python3
"""XE-15 (docs/phase-4/P4.24-xe15-explanations-pl.md): the final Polish text per item from Haiku's draft and Opus's check.
XE-13's merge (scripts/xe13/merge.py) for Polish and the XE-15 scope.

- Opus `keep`: Haiku's text; `fix`: Opus's text; `en_wrong`: no Polish text (the English one goes back for repair, the item is not in the bundle).
- An item Opus did not return (failed or cut-off request, item left out) is listed under `unchecked` for a rerun; it is not in the bundle.
- Mechanical flags (never silent): empty or untrimmed text, over 300 characters, an English quote of `en` missing in `pl`, formal or plural
  address (Pan/Pani/Państwo, wy forms; not 'was', which is mostly the English verb left unquoted), second-person past or conditional forms that show the learner's gender (-łeś/-łaś, -łbyś/-łabyś),
  Cyrillic letters. Flags are listed for reading; they do not change a text by themselves.

usage: python3 -I scripts/xe15/merge.py
in:    tmp/xe15/export.json, tmp/xe15/pl-haiku-results.jsonl, tmp/xe15/pl-opus-pilot-results.jsonl, tmp/xe15/pl-opus*-results.jsonl
out:   tmp/xe15/final-pl.json (texts, not in Git), docs/phase-4/xe15/merge-summary.json (counts and item ids, no texts)
"""
import collections, json, re
from pathlib import Path

T, D = Path('tmp/xe15'), Path('docs/phase-4/xe15')
items = {i['id']: i for i in json.loads((T / 'export.json').read_text())['items']
         if i['locales']['pl'] == 'none' and i['locales']['en'] == 'current'}


def results(path):
    out, holds = {}, []
    for line in path.read_text().splitlines():
        r = json.loads(line)
        if r['result']['type'] != 'succeeded' or r['result']['message']['stop_reason'] != 'end_turn':
            holds.append(r['custom_id']); continue
        text = ''.join(c.get('text', '') for c in r['result']['message']['content'] if c['type'] == 'text')
        try:
            rows = json.loads(text)['results']
        except (json.JSONDecodeError, KeyError, TypeError):
            holds.append(r['custom_id']); continue
        for row in rows:
            if row.get('id') in items:
                out[row['id']] = row
    return out, holds


haiku, haiku_holds = results(T / 'pl-haiku-results.jsonl')
opus, opus_holds = {}, []
for step in ('pl-opus-pilot', 'pl-opus', 'pl-opus-a', 'pl-opus-b', 'pl-opus-rerun'):
    p = T / f'{step}-results.jsonl'
    if p.exists():
        got, holds = results(p)
        assert not set(got) & set(opus), f'{step}: an item checked twice'
        opus.update(got); opus_holds += holds

# A quote opens after a space, a bracket or the start and may hold apostrophes inside words ('wasn't', 'o'clock').
QUOTE = re.compile(r"(?:^|(?<=[\s(\[/—–-]))'((?:[^']|'(?=[A-Za-z]))+?)'(?![A-Za-z])")
QUOTED = re.compile(r"'[^']*'")
FORMAL = re.compile(r'\b(Pan|Pani|Pana|Panu|Panem|Państwo|Państwa)\b')
PLURAL_YOU = re.compile(r'\b(wy|wam|macie|jesteście|możecie|musicie|powinniście|wybierzcie|zwróćcie|pamiętajcie|użyjcie)\b', re.I)
GENDERED = re.compile(r'\b\w+(łeś|łaś|łbyś|łabyś)\b', re.I)
CYRILLIC = re.compile(r'[Ѐ-ӿ]')
final, unchecked, en_wrong, flags = {}, [], [], collections.defaultdict(list)
actions = collections.Counter()
for iid in sorted(items):
    o = opus.get(iid)
    if o is None:
        unchecked.append(iid); continue
    actions[o['action']] += 1
    if o['action'] == 'en_wrong':
        en_wrong.append({'id': iid, 'problem': o['problem']}); continue
    pl = o['pl'] if o['action'] == 'fix' else (haiku.get(iid) or {}).get('pl', '')
    if o['action'] == 'keep' and iid not in haiku:
        unchecked.append(iid); continue
    final[iid] = {'id': iid, 'pl': pl, 'source': 'opus' if o['action'] == 'fix' else 'haiku', 'problem': o['problem']}
    en = items[iid]['en']['text']
    plain = QUOTED.sub("''", pl)  # Polish words only: English quotes may hold 'you', 'was', 'Pan'.
    if not pl.strip() or pl != pl.strip():
        flags['empty_or_untrimmed'].append(iid)
    if len(pl) > 300:
        flags['over_300'].append(iid)
    missing = [q for q in QUOTE.findall(en) if q not in pl and q.lower() not in pl.lower()]
    if missing:
        flags['quote_missing'].append(iid)
    if FORMAL.search(plain):
        flags['formal_address'].append(iid)
    if PLURAL_YOU.search(plain):
        flags['plural_address'].append(iid)
    if GENDERED.search(plain):
        flags['gendered_form'].append(iid)
    if CYRILLIC.search(pl):
        flags['cyrillic'].append(iid)

(T / 'final-pl.json').write_text(json.dumps({'items': list(final.values())}, ensure_ascii=False, indent=1) + '\n')
summary = {'format': 'xe15-merge/1', 'items': len(items), 'haiku_returned': len(haiku), 'haiku_holds': haiku_holds,
           'opus_checked': len(opus), 'opus_holds': opus_holds, 'actions': dict(actions), 'final': len(final),
           'source': dict(collections.Counter(f['source'] for f in final.values())), 'unchecked': unchecked, 'en_wrong': en_wrong,
           'flags': {k: v for k, v in sorted(flags.items())}}
(D / 'merge-summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=1) + '\n')
print(json.dumps({k: (v if not isinstance(v, (list, dict)) or k in ('actions', 'source') else (len(v) if isinstance(v, list) else {a: len(b) for a, b in v.items()}))
                  for k, v in summary.items()}, ensure_ascii=False, indent=1))
