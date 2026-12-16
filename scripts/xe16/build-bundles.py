#!/usr/bin/env python3
"""XE-16 (docs/phase-4/P4.25-xe16-ordering-explanations.md): the three bundles MultiAdmin applies, in this order.

1. explanations-xe16.json: XE-3's revision format (exam:apply-explanations --bundle=xe16, ApplyExplanationsRevision), reason
   explanations_xe16. The items had no rows at export: every language is inserted (`before` null, `ru_mode` new), as in XE-5.
2. explanations-xe16-es.json: XE-11's Spanish format (--bundle=xe16es, ApplyExplanationsEs), reason explanations_xe16_es.
3. explanations-xe16-pl.json: the same format in Polish (--bundle=xe16pl), reason explanations_xe16_pl.
   Bundles 2 and 3 bind each row to the new English text (`en_sha256`), so they can only be written after bundle 1.

Texts: tmp/xe16/final.json (scripts/xe16/merge.py; items with a blocking flag are left out). Items and specification versions: the
SELECT-only export tmp/xe16/export.json.

usage: python3 -I scripts/xe16/build-bundles.py <MultiAdmin>/resources/data/edu
"""
import collections, hashlib, json, sys
from pathlib import Path

T, D, dest = Path('tmp/xe16'), Path('docs/phase-4/xe16'), Path(sys.argv[1])
exported = json.loads((T / 'export.json').read_text())
items = {i['id']: i for i in exported['items']}
specs = {t['slug']: t['spec']['version'] for t in exported['topics']}
summary = json.loads((D / 'merge-summary.json').read_text())
blocked = set(summary['blocked'])
final = [f for f in json.loads((T / 'final.json').read_text())['items'] if f['id'] not in blocked]
sha = lambda s: hashlib.sha256(s.encode()).hexdigest()

revision, spanish, polish = [], [], []
for f in sorted(final, key=lambda x: x['id']):
    item = items[f['id']]
    assert item['type'] == 'ordering' and item['spec_version'] == specs[item['topic']], f['id']
    for lang in ('en', 'ru', 'uk', 'es', 'pl'):
        assert f[lang] == f[lang].strip() and 0 < len(f[lang]) <= 300, (f['id'], lang)
    head = {'item_id': f['id'], 'content_hash': item['content_hash'], 'topic': item['topic'], 'spec_version': item['spec_version']}
    revision.append({**head, 'before': {'en': None, 'ru': None, 'uk': None}, 'ru_mode': 'new', 'en': f['en'], 'ru': f['ru'], 'uk': f['uk']})
    spanish.append({**head, 'en_sha256': sha(f['en']), 'es': f['es']})
    polish.append({**head, 'en_sha256': sha(f['en']), 'pl': f['pl']})

source = ('gonative-exam-prep docs/phase-4/P4.25-xe16-ordering-explanations.md: the ordering items Grammar Practice\'s written-translation '
          'batches inserted on 2026-12-14/15 (source_ref gp:written:…); Opus 5.5 wrote and checked every item in five languages')
models = ['claude-opus-5-5']
out = {}
for name, bundle in (('explanations-xe16.json', {'format': 'edu-explanations-xe3/v1', 'reason': 'explanations_xe16', 'source': source,
                                                 'models': models, 'items': revision}),
                     ('explanations-xe16-es.json', {'format': 'edu-explanations-es/v1', 'reason': 'explanations_xe16_es', 'source': source,
                                                    'models': models, 'items': spanish}),
                     ('explanations-xe16-pl.json', {'format': 'edu-explanations-pl/v1', 'reason': 'explanations_xe16_pl', 'source': source,
                                                    'models': models, 'items': polish})):
    raw = json.dumps(bundle, ensure_ascii=False, indent=1) + '\n'
    (dest / name).write_text(raw)
    out[name] = {'items': len(bundle['items']), 'topics': len({i['topic'] for i in bundle['items']}), 'bytes': len(raw.encode()), 'sha256': sha(raw)}
out['left_out'] = {'blocked': sorted(blocked), 'rejected': summary['rejected'], 'unchecked': summary['unchecked']}
out['cefr'] = dict(sorted(collections.Counter(items[f['id']]['cefr'] for f in final).items()))
print(json.dumps(out, indent=1))
