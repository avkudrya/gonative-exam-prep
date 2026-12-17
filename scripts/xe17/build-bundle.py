#!/usr/bin/env python3
"""XE-17 (docs/phase-4/P4.26-xe17-explanations-pt.md): the Brazilian Portuguese bundle MultiAdmin applies (exam:apply-explanations
--bundle=xe17, ApplyExplanationsEs, ExplanationsBundleXe17). One entry per item of tmp/xe17/final-pt.json (merge.py): content_hash and spec version at
export, `en_sha256` (the English text the Portuguese one carries) and `pt`. Items with an English text Opus found wrong, or not checked, are
not in it. Refuses if any item already had a Portuguese row at export, or if merge.py left a blocking flag.

usage: python3 -I scripts/xe17/build-bundle.py <MultiAdmin>/resources/data/edu/explanations-xe17.json
"""
import collections, hashlib, json, sys
from pathlib import Path

T, dest = Path('tmp/xe17'), Path(sys.argv[1])
exported = json.loads((T / 'export.json').read_text())
items = {i['id']: i for i in exported['items']}
final = json.loads((T / 'final-pt.json').read_text())['items']
summary = json.loads(Path('docs/phase-4/xe17/merge-summary.json').read_text())
blocking = ('empty_or_untrimmed', 'tu_or_formal', 'cyrillic', 'over_300', 'tense_in_portuguese')
# Flags read item by item (docs/phase-4/P4.26 §Reading): 'european' left only on Brazilian words.
REVIEWED = {'european': {45617: "'caminho gelado' = an icy path, Brazilian too"}}
assert summary['final'] == len(final) and not any(summary['flags'].get(k) for k in blocking), 'merge flags'
for k, ok in REVIEWED.items():
    assert set(summary['flags'].get(k, [])) <= set(ok), f'{k}: unread items'
sha = lambda s: hashlib.sha256(s.encode()).hexdigest()

entries = []
for f in sorted(final, key=lambda x: x['id']):
    item = items[f['id']]
    assert item['locales']['pt'] == 'none' and item['locales']['en'] == 'current', f['id']
    assert item['en']['sha256'] == sha(item['en']['text']), f['id']
    assert f['pt'] == f['pt'].strip() and f['pt'] and len(f['pt']) <= 300, f['id']
    entries.append({'item_id': f['id'], 'content_hash': item['content_hash'], 'topic': item['topic'], 'spec_version': item['spec_version'],
                    'en_sha256': item['en']['sha256'], 'pt': f['pt']})

bundle = {'format': 'edu-explanations-pt/v1', 'reason': 'explanations_xe17_pt',
          'source': f"gonative-exam-prep docs/phase-4/P4.26-xe17-explanations-pt.md: the shared grammar items, production export "
                    f"{exported['summary']['scanned_at']}; "
                    f"Haiku 5.5 wrote Brazilian Portuguese from the checked English text, Opus 5.5 checked every item",
          'models': ['claude-haiku-5-5', 'claude-opus-5-5'], 'items': entries}
raw = json.dumps(bundle, ensure_ascii=False, indent=1) + '\n'
dest.write_text(raw)
print(json.dumps({'items': len(entries), 'topics': len({e['topic'] for e in entries}), 'gp': sum(1 for e in entries if items[e['item_id']]['gp']),
                  'source': dict(collections.Counter(f['source'] for f in final)), 'left_out': {'en_wrong': len(summary['en_wrong']),
                  'unchecked': len(summary['unchecked'])}, 'normalised': len(summary.get('normalised', [])), 'bytes': len(raw.encode()), 'sha256': sha(raw)}, indent=1))
