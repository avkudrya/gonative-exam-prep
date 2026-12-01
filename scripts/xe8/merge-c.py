#!/usr/bin/env python3
"""XE-8 step c (docs/phase-4/P4.17-xe8-explanations.md): fold Opus's recheck of the three rv6 items into the final texts.

- 1949, 2126 (part A): Opus's result replaces the earlier one. `keep` keeps their current (XE-2) texts, `fix` takes Opus's texts,
  `reject` drops the item.
- 50659 (part B): added unless Opus rejects it; it has no texts, so the action must be `fix`.
The earlier final files are kept as final-*-pre-rv6.json. Checks as the other steps: one result per item, end_turn, texts in
length, no Cyrillic in en.

usage: python3 -I scripts/xe8/merge-c.py
out:   tmp/xe8/final-a.json, final-b.json (bank content, not in Git), docs/phase-4/xe8/c-opus-summary.json (ids, actions, no texts)
"""
import json, re, shutil
from pathlib import Path

out = Path('tmp/xe8')
items = {i['id']: i for i in json.loads((out / 'items.json').read_text())['items']}
results = {}
for line in (out / 'c-opus-results.jsonl').read_text().splitlines():
    r = json.loads(line)
    assert r['result']['type'] == 'succeeded' and r['result']['message']['stop_reason'] == 'end_turn', r['custom_id']
    for x in json.loads(next(b['text'] for b in r['result']['message']['content'] if b['type'] == 'text'))['results']:
        results[x['id']] = x
assert set(results) == {1949, 2126, 50659}, sorted(results)
CYR = re.compile(r'[А-Яа-яЁёІіЇїЄєҐґ]')


def texts(x):
    for lang in ('en', 'ru', 'uk'):
        assert x[lang].strip() and len(x[lang].strip()) <= 300, (x['id'], lang)
    assert not CYR.search(x['en']), x['id']
    return {k: x[k].strip() for k in ('en', 'ru', 'uk')}


for name in ('final-a.json', 'final-b.json'):
    pre = out / name.replace('.json', '-pre-rv6.json')
    if not pre.exists():
        shutil.copy(out / name, pre)
fa = json.loads((out / 'final-a-pre-rv6.json').read_text())
fb = json.loads((out / 'final-b-pre-rv6.json').read_text())
summary = {}
a_items = [x for x in fa['items'] if x['id'] not in (1949, 2126)]
for i in (1949, 2126):
    x, item = results[i], items[i]
    summary[i] = {k: x[k] for k in ('action', 'key_ok', 'current_correct', 'accepted_missing', 'problem', 'key_reason')}
    if x['action'] == 'reject':
        continue
    base = {'id': i, 'topic': item['topic'], 'type': item['type'], 'cefr': item['cefr'], 'action': x['action'], 'ru_source': 'model'}
    t = {k: item['explanations'][k]['text'] for k in ('en', 'ru', 'uk')} if x['action'] == 'keep' else texts(x)
    a_items.append({**base, **t})
fa['items'] = sorted(a_items, key=lambda r: r['id'])
x, item = results[50659], items[50659]
summary[50659] = {k: x[k] for k in ('action', 'key_ok', 'current_correct', 'accepted_missing', 'problem', 'key_reason')}
b_items = [r for r in fb['items'] if r['id'] != 50659]
if x['action'] != 'reject':
    assert x['action'] == 'fix', 'no texts to keep for 50659'
    b_items.append({'id': 50659, 'topic': item['topic'], 'type': item['type'], 'cefr': item['cefr'], 'source': 'opus', 'ru_source': 'model',
                    'teacher_replaced': False, **texts(x)})
fb['items'] = sorted(b_items, key=lambda r: r['id'])
(out / 'final-a.json').write_text(json.dumps(fa, ensure_ascii=False, indent=1))
(out / 'final-b.json').write_text(json.dumps(fb, ensure_ascii=False, indent=1))
Path('docs/phase-4/xe8/c-opus-summary.json').write_text(json.dumps({'format': 'xe8-c-opus-summary/1', 'items': summary}, ensure_ascii=False, indent=1) + '\n')
print(json.dumps({'final_a': len(fa['items']), 'final_b': len(fb['items']), **{str(k): v['action'] for k, v in summary.items()}}, ensure_ascii=False))
