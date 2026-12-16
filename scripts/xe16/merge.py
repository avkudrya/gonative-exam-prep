#!/usr/bin/env python3
"""XE-16 (docs/phase-4/P4.25-xe16-ordering-explanations.md): the final explanations of the 400 ordering items, XE-5's rules in five languages.

- `write`: Opus's texts (en, ru, uk, es, pl);
- `reject`: no explanation (the item stays hidden); listed for WG with the reason;
- an item Opus returned nothing for (failed or cut-off request, item left out) is listed under `unchecked` for opus-rerun;
- other correct orders Opus found (`accepted_missing`) and its doubts go to WG; they do not hold the explanation back.
- Mechanical flags (never silent; blocking ones keep the item out of the bundles until read and fixed):
  every language: empty or untrimmed, over 300 characters, an English quote of `en` missing (read-only: a quote may be rephrased);
  en/es/pl: Cyrillic letters; ru: Ukrainian-only letters (і ї є ґ); uk: Russian-only letters (ы э ъ ё) or none of і ї є;
  es: vosotros forms; pl: formal or plural address, second-person forms that show the learner's gender (as XE-15).

usage: python3 -I scripts/xe16/merge.py
in:    tmp/xe16/export.json, tmp/xe16/opus-results.jsonl, tmp/xe16/opus-rerun-results.jsonl (if it ran)
out:   tmp/xe16/final.json (texts, not in Git), docs/phase-4/xe16/merge-summary.json, docs/phase-4/xe16/wg-handoff.json (ids, reasons; no texts)
"""
import collections, json, re
from pathlib import Path

T, D = Path('tmp/xe16'), Path('docs/phase-4/xe16')
items = {i['id']: i for i in json.loads((T / 'export.json').read_text())['items']}
LANGS = ('en', 'ru', 'uk', 'es', 'pl')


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


opus, holds = {}, []
for step in ('opus', 'opus-rerun'):
    p = T / f'{step}-results.jsonl'
    if p.exists():
        got, h = results(p)
        assert not set(got) & set(opus), f'{step}: an item checked twice'
        opus.update(got); holds += h

QUOTE = re.compile(r"(?:^|(?<=[\s(\[/—–-]))'((?:[^']|'(?=[A-Za-z]))+?)'(?![A-Za-z])")
CYRILLIC = re.compile(r'[Ѐ-ӿ]')
UK_ONLY = re.compile(r'[іїєґІЇЄҐ]')
RU_ONLY = re.compile(r'[ыэъёЫЭЪЁ]')
VOSOTROS = re.compile(r'\b(vosotros|vosotras|os|habéis|tenéis|podéis|sois|estáis|debéis|fijaos|recordad|usad|elegid)\b', re.I)
FORMAL = re.compile(r'\b(Pan|Pani|Pana|Panu|Panem|Państwo|Państwa)\b')
PLURAL_YOU = re.compile(r'\b(wy|wam|macie|jesteście|możecie|musicie|powinniście|wybierzcie|zwróćcie|pamiętajcie|użyjcie)\b', re.I)
GENDERED = re.compile(r'\b\w+(łeś|łaś|łbyś|łabyś)\b', re.I)
BLOCKING = ('empty_or_untrimmed', 'over_300', 'cyrillic', 'ru_ukrainian_letters', 'uk_not_ukrainian', 'es_vosotros',
            'pl_formal_address', 'pl_plural_address', 'pl_gendered_form')

final, rejected, unchecked, flags = [], [], [], collections.defaultdict(list)
actions = collections.Counter()
for iid, item in sorted(items.items()):
    base = {'id': iid, 'topic': item['topic'], 'cefr': item['cefr']}
    o = opus.get(iid)
    if o is None:
        unchecked.append(iid); continue
    actions[o['action']] += 1
    if o['action'] == 'reject' or not o['key_ok']:
        rejected.append({**base, 'reason': o['key_reason'] or o['problem']}); continue
    texts = {lang: o[lang] for lang in LANGS}
    quotes = QUOTE.findall(texts['en'])
    for lang, text in texts.items():
        if not text.strip() or text != text.strip():
            flags['empty_or_untrimmed'].append([iid, lang])
        if len(text) > 300:
            flags['over_300'].append([iid, lang])
        if lang != 'en' and [q for q in quotes if q.lower() not in text.lower()]:
            flags['quote_missing'].append([iid, lang])
    # Own-language words only: quotes hold English. QUOTE keeps apostrophes inside words ('don't'), so a contraction does not pair
    # with the next quote and hide the text between them.
    plain = {lang: QUOTE.sub("''", t) for lang, t in texts.items()}
    for lang in ('en', 'es', 'pl'):
        if CYRILLIC.search(texts[lang]):
            flags['cyrillic'].append([iid, lang])
    if UK_ONLY.search(plain['ru']):
        flags['ru_ukrainian_letters'].append([iid, 'ru'])
    if RU_ONLY.search(plain['uk']) or not UK_ONLY.search(plain['uk']):
        flags['uk_not_ukrainian'].append([iid, 'uk'])
    if VOSOTROS.search(plain['es']):
        flags['es_vosotros'].append([iid, 'es'])
    if FORMAL.search(plain['pl']):
        flags['pl_formal_address'].append([iid, 'pl'])
    if PLURAL_YOU.search(plain['pl']):
        flags['pl_plural_address'].append([iid, 'pl'])
    if GENDERED.search(plain['pl']):
        flags['pl_gendered_form'].append([iid, 'pl'])
    final.append({**base, **texts})

blocked = sorted({f[0] for k in BLOCKING for f in flags.get(k, [])})
(T / 'final.json').write_text(json.dumps({'format': 'xe16-final/1', 'items': final}, ensure_ascii=False, indent=1) + '\n')
summary = {'format': 'xe16-merge/1', 'items': len(items), 'returned': len(opus), 'holds': holds, 'actions': dict(actions),
           'written': len(final), 'rejected': [r['id'] for r in rejected], 'unchecked': unchecked, 'blocked': blocked,
           'flags': {k: v for k, v in sorted(flags.items())}}
(D / 'merge-summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=1) + '\n')
(D / 'wg-handoff.json').write_text(json.dumps({
    'format': 'xe16-wg-handoff/1', 'note': 'XE-16: among the 400 ordering items GP\'s written-translation batches inserted on 2026-12-14/15, items '
    'whose key Opus found wrong (no explanation shown), doubts it noted, and other correct orders of the same cards the item does not accept. '
    'Bank repairs, extra accepted answers or retirement are WG decisions.',
    'rejected': rejected,
    'doubts': [{'id': i, 'problem': o['problem']} for i, o in sorted(opus.items()) if o['action'] == 'write' and o['problem'].strip()],
    'accepted_missing': [{'id': i, 'missing': o['accepted_missing']} for i, o in sorted(opus.items()) if o['accepted_missing']],
    'not_reviewed_yet': unchecked}, ensure_ascii=False, indent=1) + '\n')
print(json.dumps({k: (v if not isinstance(v, (list, dict)) or k == 'actions' else (len(v) if isinstance(v, list) else {a: len(b) for a, b in v.items()}))
                  for k, v in summary.items()}, ensure_ascii=False, indent=1))
