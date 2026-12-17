#!/usr/bin/env python3
"""XE-18 (docs/phase-4/P4.27-xe18-explanations-repair.md): the two bundles MultiAdmin applies, in this order.

1. explanations-xe18.json: XE-3's revision format with five languages (exam:apply-explanations --bundle=xe18,
   ApplyExplanationsRevision), reason explanations_xe18. The six items XE-17's Opus check found with a wrong English explanation get new
   en / ru / uk / es / pl texts; every row is an earlier AI text, so all five are replaced in place (`ru_mode` replace), each pinned by its
   SHA-256 at export.
2. explanations-xe18-pt.json: XE-11's format in Portuguese (--bundle=xe18pt, ApplyExplanationsEs), reason explanations_xe18_pt: a `pt` row
   per item, bound to the new English text (`en_sha256`), so it can only be written after bundle 1.

Texts: tmp/xe18/final.json (written in session, checked by an independent in-session reviewer). Items, rows and specification versions:
the SELECT-only export tmp/xe18/export.json (= deploy-ops/xe18-repair-b355246c.evidence/export-4.json).

usage: python3 -I scripts/xe18/build-bundles.py <MultiAdmin>/resources/data/edu
"""
import hashlib, json, sys
from pathlib import Path

src, dest = Path('tmp/xe18'), Path(sys.argv[1])
export = json.loads((src / 'export.json').read_text())
items = {i['id']: i for i in export['items']}
final = json.loads((src / 'final.json').read_text())['items']
sha = lambda s: hashlib.sha256(s.encode()).hexdigest()
expected = [22366, 31081, 41025, 45601, 46020, 49712]
revision_languages = ['en', 'ru', 'uk', 'es', 'pl']
assert export['format'] == 'xe18-export/1' and export['summary']['problems'] == []
assert sorted(f['id'] for f in final) == expected and sorted(items) == expected

revision, portuguese = [], []
for f in sorted(final, key=lambda x: x['id']):
    item = items[f['id']]
    rows = {r['language']: r for r in item['explanations']}
    assert sorted(rows) == sorted(revision_languages), f['id']
    assert all(r['provenance'] == 'ai_generated' for r in rows.values()), f['id']
    assert item['current'] == {**{lang: rows[lang]['row_id'] for lang in revision_languages}, 'pt': None}, f['id']
    assert item['russian_original_sha256'] is None, f['id']
    for lang in revision_languages + ['pt']:
        assert f[lang] == f[lang].strip() and 0 < len(f[lang]) <= 300, (f['id'], lang)
    head = {'item_id': f['id'], 'content_hash': item['content_hash'], 'topic': item['topic'], 'spec_version': item['spec_version']}
    revision.append({**head, 'before': {lang: rows[lang]['sha256'] for lang in revision_languages}, 'ru_mode': 'replace',
                     **{lang: f[lang] for lang in revision_languages}})
    portuguese.append({**head, 'en_sha256': sha(f['en']), 'pt': f['pt']})

source = ('gonative-exam-prep docs/phase-4/P4.27-xe18-explanations-repair.md: the six items XE-17 found with a wrong English explanation '
          '(22366, 31081, 41025, 45601, 46020, 49712), rewritten in session and checked by an independent reviewer')
models = ['claude-opus-5-5']
out = {}
for name, bundle in (('explanations-xe18.json', {'format': 'edu-explanations-xe3/v1', 'reason': 'explanations_xe18', 'source': source,
                                                 'models': models, 'items': revision}),
                     ('explanations-xe18-pt.json', {'format': 'edu-explanations-pt/v1', 'reason': 'explanations_xe18_pt', 'source': source,
                                                    'models': models, 'items': portuguese})):
    raw = json.dumps(bundle, ensure_ascii=False, indent=1) + '\n'
    (dest / name).write_text(raw)
    out[name] = {'items': len(bundle['items']), 'bytes': len(raw.encode()), 'sha256': sha(raw)}
print(json.dumps(out, indent=1))
