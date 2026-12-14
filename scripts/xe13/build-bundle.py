#!/usr/bin/env python3
"""XE-13 (docs/phase-4/P4.22-xe13-explanations-es-worksheets.md): the Spanish bundle MultiAdmin applies (exam:apply-explanations --bundle=xe13,
ApplyExplanationsEs, ExplanationsBundleXe13). One entry per item of tmp/xe13/final-es.json (merge.py): content_hash and spec version at
export, `en_sha256` (the English text the Spanish one carries) and `es`. Items with an English text Opus found wrong, or not checked, are
not in it. Refuses if any item already had a Spanish row at export.

usage: python3 -I scripts/xe13/build-bundle.py <MultiAdmin>/resources/data/edu/explanations-xe13.json
"""
import collections, hashlib, json, sys
from pathlib import Path

T, dest = Path('tmp/xe13'), Path(sys.argv[1])
exported = json.loads((T / 'items.json').read_text())
items = {i['id']: i for i in exported['items']}
final = json.loads((T / 'final-es.json').read_text())['items']
summary = json.loads(Path('docs/phase-4/xe13/merge-summary.json').read_text())
assert summary['final'] == len(final) and not summary['flags'].get('empty_or_untrimmed') and not summary['flags'].get('vosotros'), 'merge flags'
sha = lambda s: hashlib.sha256(s.encode()).hexdigest()

entries = []
for f in sorted(final, key=lambda x: x['id']):
    item = items[f['id']]
    assert not item['gp'] and item['locales']['es'] == 'none' and item['locales']['en'] == 'current', f['id']
    assert item['en']['sha256'] == sha(item['en']['text']), f['id']
    assert f['es'] == f['es'].strip() and f['es'] and len(f['es']) <= 2000, f['id']
    entries.append({'item_id': f['id'], 'content_hash': item['content_hash'], 'topic': item['topic'], 'spec_version': item['spec_version'],
                    'en_sha256': item['en']['sha256'], 'es': f['es']})

bundle = {'format': 'edu-explanations-es/v1', 'reason': 'explanations_xe13_es',
          'source': f"gonative-exam-prep docs/phase-4/P4.22-xe13-explanations-es-worksheets.md: the grammar items only Worksheets shows (error_correction, transformation, word_forms), production export "
                    f"{exported['exported_at']}; Haiku 5.5 wrote Spanish from the checked English text, Opus 5.5 checked every item",
          'models': ['claude-haiku-5-5', 'claude-opus-5-5'], 'items': entries}
raw = json.dumps(bundle, ensure_ascii=False, indent=1) + '\n'
dest.write_text(raw)
print(json.dumps({'items': len(entries), 'topics': len({e['topic'] for e in entries}),
                  'source': dict(collections.Counter(f['source'] for f in final)), 'left_out': {'en_wrong': len(summary['en_wrong']),
                  'unchecked': len(summary['unchecked'])}, 'bytes': len(raw.encode()), 'sha256': sha(raw)}, indent=1))
