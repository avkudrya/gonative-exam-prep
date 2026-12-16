#!/usr/bin/env python3
"""XE-15 (docs/phase-4/P4.24-xe15-explanations-pl.md): the Polish bundle MultiAdmin applies (exam:apply-explanations --bundle=xe15,
ApplyExplanationsEs, ExplanationsBundleXe15). One entry per item of tmp/xe15/final-pl.json (merge.py): content_hash and spec version at
export, `en_sha256` (the English text the Polish one carries) and `pl`. Items with an English text Opus found wrong, or not checked, are
not in it. Refuses if any item already had a Polish row at export, or if merge.py left a blocking flag.

usage: python3 -I scripts/xe15/build-bundle.py <MultiAdmin>/resources/data/edu/explanations-xe15.json
"""
import collections, hashlib, json, sys
from pathlib import Path

T, dest = Path('tmp/xe15'), Path(sys.argv[1])
exported = json.loads((T / 'export.json').read_text())
items = {i['id']: i for i in exported['items']}
final = json.loads((T / 'final-pl.json').read_text())['items']
summary = json.loads(Path('docs/phase-4/xe15/merge-summary.json').read_text())
blocking = ('empty_or_untrimmed', 'formal_address', 'plural_address', 'gendered_form', 'cyrillic')
assert summary['final'] == len(final) and not any(summary['flags'].get(k) for k in blocking), 'merge flags'
sha = lambda s: hashlib.sha256(s.encode()).hexdigest()

entries = []
for f in sorted(final, key=lambda x: x['id']):
    item = items[f['id']]
    assert item['locales']['pl'] == 'none' and item['locales']['en'] == 'current', f['id']
    assert item['en']['sha256'] == sha(item['en']['text']), f['id']
    assert f['pl'] == f['pl'].strip() and f['pl'] and len(f['pl']) <= 2000, f['id']
    entries.append({'item_id': f['id'], 'content_hash': item['content_hash'], 'topic': item['topic'], 'spec_version': item['spec_version'],
                    'en_sha256': item['en']['sha256'], 'pl': f['pl']})

bundle = {'format': 'edu-explanations-pl/v1', 'reason': 'explanations_xe15_pl',
          'source': f"gonative-exam-prep docs/phase-4/P4.24-xe15-explanations-pl.md: the shared grammar items, production export "
                    f"{exported['summary']['scanned_at']}; "
                    f"Haiku 5.5 wrote Polish from the checked English text, Opus 5.5 checked every item",
          'models': ['claude-haiku-5-5', 'claude-opus-5-5'], 'items': entries}
raw = json.dumps(bundle, ensure_ascii=False, indent=1) + '\n'
dest.write_text(raw)
print(json.dumps({'items': len(entries), 'topics': len({e['topic'] for e in entries}), 'gp': sum(1 for e in entries if items[e['item_id']]['gp']),
                  'source': dict(collections.Counter(f['source'] for f in final)), 'left_out': {'en_wrong': len(summary['en_wrong']),
                  'unchecked': len(summary['unchecked'])}, 'bytes': len(raw.encode()), 'sha256': sha(raw)}, indent=1))
