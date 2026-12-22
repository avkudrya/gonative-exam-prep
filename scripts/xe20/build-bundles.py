#!/usr/bin/env python3
"""XE-20 (docs/phase-4/P4.29-xe20-explanations-repair-de.md): the two bundles MultiAdmin applies, in this order (after XE-19).

1. explanations-xe20.json: XE-3's revision format with six languages (exam:apply-explanations --bundle=xe20, ApplyExplanationsRevision),
   reason explanations_xe20. The two items XE-19's Opus check found with a wrong English explanation (7201, 30183) get new en / ru / uk / es /
   pl / pt texts; every row is an earlier AI text, so all six are replaced in place (`ru_mode` replace), each pinned by its SHA-256 at export.
2. explanations-xe20-de.json: XE-11's format in German (--bundle=xe20de, ApplyExplanationsEs), reason explanations_xe20_de: a `de` row for
   the two items, bound to their new English text (`en_sha256`, so only after bundle 1), and for the 13 items XE-19's Opus check did not
   return (bound to their current English text).

Texts: tmp/xe20/final.json (written in session, checked by an independent in-session reviewer: tmp/xe20/review.json). Items, rows and
specification versions: the SELECT-only export tmp/xe20/export.json (= deploy-ops/xe20-repair-e87a8c01.evidence/export.json).

usage: python3 -I scripts/xe20/build-bundles.py <MultiAdmin>/resources/data/edu
"""
import hashlib, json, sys
from pathlib import Path

src, dest = Path('tmp/xe20'), Path(sys.argv[1])
export = json.loads((src / 'export.json').read_text())
items = {i['id']: i for i in export['items']}
final = {f['id']: f for f in json.loads((src / 'final.json').read_text())['items']}
sha = lambda s: hashlib.sha256(s.encode()).hexdigest()
repaired = [7201, 30183]
unchecked = [6964, 7545, 21939, 27001, 27005, 28802, 41010, 43594, 45602, 48107, 48399, 48408, 49803]
revision_languages = ['en', 'ru', 'uk', 'es', 'pl', 'pt']
assert export['format'] == 'xe20-export/1' and export['summary']['problems'] == []
assert sorted(final) == sorted(items) == sorted(repaired + unchecked)

revision, german = [], []
for iid in sorted(final):
    f, item = final[iid], items[iid]
    rows = {r['language']: r for r in item['explanations']}
    assert sorted(rows) == sorted(revision_languages), iid
    assert all(r['provenance'] == 'ai_generated' for r in rows.values()), iid
    assert item['current'] == {**{lang: rows[lang]['row_id'] for lang in revision_languages}, 'de': None}, iid
    head = {'item_id': iid, 'content_hash': item['content_hash'], 'topic': item['topic'], 'spec_version': item['spec_version']}
    langs = revision_languages + ['de'] if iid in repaired else ['de']
    for lang in langs:
        assert f[lang] == f[lang].strip() and 0 < len(f[lang]) <= 300, (iid, lang)
    if iid in repaired:
        assert item['russian_original_sha256'] is None, iid
        revision.append({**head, 'before': {lang: rows[lang]['sha256'] for lang in revision_languages}, 'ru_mode': 'replace',
                         **{lang: f[lang] for lang in revision_languages}})
        en = f['en']
    else:
        assert set(f) == {'id', 'de'}, iid
        en = rows['en']['text']
    german.append({**head, 'en_sha256': sha(en), 'de': f['de']})

source = ('gonative-exam-prep docs/phase-4/P4.29-xe20-explanations-repair-de.md: the 15 items XE-19 left without German (en_wrong 7201, 30183; '
          '13 not checked), written in session and checked by an independent reviewer')
models = ['claude-opus-5-5']
out = {}
for name, bundle in (('explanations-xe20.json', {'format': 'edu-explanations-xe3/v1', 'reason': 'explanations_xe20', 'source': source,
                                                 'models': models, 'items': revision}),
                     ('explanations-xe20-de.json', {'format': 'edu-explanations-de/v1', 'reason': 'explanations_xe20_de', 'source': source,
                                                    'models': models, 'items': german})):
    raw = json.dumps(bundle, ensure_ascii=False, indent=1) + '\n'
    (dest / name).write_text(raw)
    out[name] = {'items': len(bundle['items']), 'bytes': len(raw.encode()), 'sha256': sha(raw)}
print(json.dumps(out, indent=1))
