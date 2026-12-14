#!/usr/bin/env python3
"""XE-14 (docs/phase-4/P4.23-xe14-explanations-repair.md): the two bundles MultiAdmin applies, in this order.

1. explanations-xe14.json: XE-3's revision format (exam:apply-explanations --bundle=xe14, ApplyExplanationsRevision), reason
   explanations_xe14. The three items XE-13's Opus check found with a wrong English explanation get new en / ru / uk texts; every row is an
   earlier AI text, so all three are replaced in place (`ru_mode` replace), each pinned by its SHA-256 at export.
2. explanations-xe14-es.json: XE-11's Spanish format (--bundle=xe14es, ApplyExplanationsEs), reason explanations_xe14_es: an `es`
   row per item, bound to the new English text (`en_sha256`), so it can only be written after bundle 1.

Texts: tmp/xe14/final.json (written in session, checked by an independent in-session reviewer). Items, rows and specification versions:
the SELECT-only export tmp/xe14/{items,topics}.json.

usage: python3 -I scripts/xe14/build-bundles.py <MultiAdmin>/resources/data/edu
"""
import hashlib, json, sys
from pathlib import Path

src, dest = Path('tmp/xe14'), Path(sys.argv[1])
items = {i['id']: i for i in json.loads((src / 'items.json').read_text())['items']}
topics = {t['slug']: t for t in json.loads((src / 'topics.json').read_text())['topics']}
final = json.loads((src / 'final.json').read_text())['items']
sha = lambda s: hashlib.sha256(s.encode()).hexdigest()
expected = [23339, 49374, 49408]
assert sorted(f['id'] for f in final) == expected and sorted(items) == expected

revision, spanish = [], []
for f in sorted(final, key=lambda x: x['id']):
    item = items[f['id']]
    rows = item['explanations']
    assert set(rows) == {'en', 'ru', 'uk'}, f['id']
    assert all(r['provenance'] == 'ai_generated' for r in rows.values()), f['id']
    for lang in ('en', 'ru', 'uk', 'es'):
        assert f[lang] == f[lang].strip() and 0 < len(f[lang]) <= 300, (f['id'], lang)
    head = {'item_id': f['id'], 'content_hash': item['content_hash'], 'topic': item['topic'],
            'spec_version': topics[item['topic']]['spec']['version']}
    revision.append({**head, 'before': {lang: sha(rows[lang]['text']) for lang in ('en', 'ru', 'uk')}, 'ru_mode': 'replace',
                     'en': f['en'], 'ru': f['ru'], 'uk': f['uk']})
    spanish.append({**head, 'en_sha256': sha(f['en']), 'es': f['es']})

source = ('gonative-exam-prep docs/phase-4/P4.23-xe14-explanations-repair.md: the three items XE-13 found with a wrong English explanation '
          '(23339, 49374, 49408), rewritten in session and checked by an independent reviewer')
models = ['claude-opus-5-5']
out = {}
for name, bundle in (('explanations-xe14.json', {'format': 'edu-explanations-xe3/v1', 'reason': 'explanations_xe14', 'source': source,
                                                 'models': models, 'items': revision}),
                     ('explanations-xe14-es.json', {'format': 'edu-explanations-es/v1', 'reason': 'explanations_xe14_es', 'source': source,
                                                    'models': models, 'items': spanish})):
    raw = json.dumps(bundle, ensure_ascii=False, indent=1) + '\n'
    (dest / name).write_text(raw)
    out[name] = {'items': len(bundle['items']), 'bytes': len(raw.encode()), 'sha256': sha(raw)}
print(json.dumps(out, indent=1))
