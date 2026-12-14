#!/usr/bin/env python3
"""XE-13 (docs/phase-4/P4.22-xe13-explanations-es-worksheets.md): the final Spanish text per item from Haiku's draft and Opus's check.
XE-11's merge (scripts/xe11/merge.py) for the XE-13 scope.

- Opus `keep`: Haiku's text; `fix`: Opus's text; `en_wrong`: no Spanish text (the English one goes back for repair, the item is not in the bundle).
- An item Opus did not return (failed or cut-off request, item left out) is listed under `unchecked` for a rerun; it is not in the bundle.
- Mechanical flags (never silent): empty or untrimmed text, over 300 characters, an English quote of `en` missing in `es`, vosotros forms,
  words used only in Spain. Flags are listed for reading; they do not change a text by themselves.

usage: python3 -I scripts/xe13/merge.py
in:    tmp/xe13/items.json, tmp/xe13/es-haiku-results.jsonl, tmp/xe13/es-opus-pilot-results.jsonl, tmp/xe13/es-opus*-results.jsonl
out:   tmp/xe13/final-es.json (texts, not in Git), docs/phase-4/xe13/merge-summary.json (counts and item ids, no texts)
"""
import collections, json, re
from pathlib import Path

T, D = Path('tmp/xe13'), Path('docs/phase-4/xe13')
items = {i['id']: i for i in json.loads((T / 'items.json').read_text())['items'] if i['locales']['es'] == 'none'}


def results(path):
    out, holds = {}, []
    for line in path.read_text().splitlines():
        r = json.loads(line)
        if r['result']['type'] != 'succeeded' or r['result']['message']['stop_reason'] != 'end_turn':
            holds.append(r['custom_id']); continue
        text = ''.join(c.get('text', '') for c in r['result']['message']['content'] if c['type'] == 'text')
        for row in json.loads(text)['results']:
            if row['id'] in items:
                out[row['id']] = row
    return out, holds


haiku, haiku_holds = results(T / 'es-haiku-results.jsonl')
opus, opus_holds = {}, []
for step in ('es-opus-pilot', 'es-opus', 'es-opus-a', 'es-opus-b', 'es-opus-rerun'):
    p = T / f'{step}-results.jsonl'
    if p.exists():
        got, holds = results(p)
        assert not set(got) & set(opus), f'{step}: an item checked twice'
        opus.update(got); opus_holds += holds

# A quote opens after a space, a bracket or the start and may hold apostrophes inside words ('wasn't', 'o'clock').
QUOTE = re.compile(r"(?:^|(?<=[\s(\[/—–-]))'((?:[^']|'(?=[A-Za-z]))+?)'(?![A-Za-z])")
VOSOTROS = re.compile(r'\b(vosotros|vosotras|os\s+\w+|habéis|tenéis|podéis|sois|estáis|queréis|sabéis)\b', re.I)
SPAIN = re.compile(r'\b(coger|cogió|vale|ordenador|móvil|zumo|vosotros)\b', re.I)
final, unchecked, en_wrong, flags = {}, [], [], collections.defaultdict(list)
actions = collections.Counter()
for iid in sorted(items):
    o = opus.get(iid)
    if o is None:
        unchecked.append(iid); continue
    actions[o['action']] += 1
    if o['action'] == 'en_wrong':
        en_wrong.append({'id': iid, 'problem': o['problem']}); continue
    es = o['es'] if o['action'] == 'fix' else (haiku.get(iid) or {}).get('es', '')
    if o['action'] == 'keep' and iid not in haiku:
        unchecked.append(iid); continue
    final[iid] = {'id': iid, 'es': es, 'source': 'opus' if o['action'] == 'fix' else 'haiku', 'problem': o['problem']}
    en = items[iid]['en']['text']
    if not es.strip() or es != es.strip():
        flags['empty_or_untrimmed'].append(iid)
    if len(es) > 300:
        flags['over_300'].append(iid)
    missing = [q for q in QUOTE.findall(en) if q not in es and q.lower() not in es.lower()]
    if missing:
        flags['quote_missing'].append(iid)
    if VOSOTROS.search(es):
        flags['vosotros'].append(iid)
    if SPAIN.search(es):
        flags['spain_word'].append(iid)

(T / 'final-es.json').write_text(json.dumps({'items': list(final.values())}, ensure_ascii=False, indent=1) + '\n')
summary = {'format': 'xe13-merge/1', 'items': len(items), 'haiku_returned': len(haiku), 'haiku_holds': haiku_holds,
           'opus_checked': len(opus), 'opus_holds': opus_holds, 'actions': dict(actions), 'final': len(final),
           'source': dict(collections.Counter(f['source'] for f in final.values())), 'unchecked': unchecked, 'en_wrong': en_wrong,
           'flags': {k: v for k, v in sorted(flags.items())}}
(D / 'merge-summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=1) + '\n')
print(json.dumps({k: (v if not isinstance(v, (list, dict)) or k in ('actions', 'source') else (len(v) if isinstance(v, list) else {a: len(b) for a, b in v.items()}))
                  for k, v in summary.items()}, ensure_ascii=False, indent=1))
