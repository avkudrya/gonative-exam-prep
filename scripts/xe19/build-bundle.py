#!/usr/bin/env python3
"""XE-19 (docs/phase-4/P4.28-xe19-explanations-de.md): the German bundle MultiAdmin applies (exam:apply-explanations --bundle=xe19,
ApplyExplanationsEs, ExplanationsBundleXe19). One entry per item of tmp/xe19/final-de.json (merge.py): content_hash and spec version at
export, `en_sha256` (the English text the German one carries) and `de`. Items with an English text Opus found wrong, or not checked, are
not in it. Refuses if any item already had a German row at export, or if merge.py left a blocking flag that was not read.

usage: python3 -I scripts/xe19/build-bundle.py <MultiAdmin>/resources/data/edu/explanations-xe19.json
"""
import collections, hashlib, json, sys
from pathlib import Path

T, dest = Path('tmp/xe19'), Path(sys.argv[1])
exported = json.loads((T / 'export.json').read_text())
items = {i['id']: i for i in exported['items']}
final = json.loads((T / 'final-de.json').read_text())['items']
summary = json.loads(Path('docs/phase-4/xe19/merge-summary.json').read_text())
blocking = ('empty_or_untrimmed', 'over_300', 'same_as_en', 'cyrillic', 'polite_address', 'gender_marks', 'swiss_or_old_spelling',
            'tense_in_german')
# Flags read item by item (docs/phase-4/P4.28 §5): the items left under a blocking flag are correct German.
REVIEWED: dict[str, dict[int, str]] = {
    'gender_marks': {i: "'die Schüler' = the students of the English sentence, not the learner" for i in
                     (29323, 30417, 31735, 41680, 44067, 45997, 47047, 48757, 48879, 49101)},
    'polite_address': {25399: "'Sie fragt' = 'it (die Frage) asks', a new sentence after the quoted question"},
    'tense_in_german': {4111: "'Perfekt-Infinitiv' = perfect infinitive, a form, not a tense name",
                        26692: "'Verlaufsform mit -ing' = continuous form, as en says 'a continuous form'",
                        28272: "'Partizip Präsens' = present participle, as en says", 40507: "'Partizip-Präsens-Form' = present participle, as en says"},
}
assert summary['final'] == len(final), 'merge summary'
for k in blocking:
    left = set(summary['flags'].get(k, [])) - set(REVIEWED.get(k, {}))
    assert not left, f'{k}: unread items {sorted(left)[:20]}'
sha = lambda s: hashlib.sha256(s.encode()).hexdigest()

entries = []
for f in sorted(final, key=lambda x: x['id']):
    item = items[f['id']]
    assert item['locales']['de'] == 'none' and item['locales']['en'] == 'current', f['id']
    assert item['en']['sha256'] == sha(item['en']['text']), f['id']
    assert f['de'] == f['de'].strip() and f['de'] and len(f['de']) <= 300, f['id']
    entries.append({'item_id': f['id'], 'content_hash': item['content_hash'], 'topic': item['topic'], 'spec_version': item['spec_version'],
                    'en_sha256': item['en']['sha256'], 'de': f['de']})

bundle = {'format': 'edu-explanations-de/v1', 'reason': 'explanations_xe19_de',
          'source': f"gonative-exam-prep docs/phase-4/P4.28-xe19-explanations-de.md: the shared grammar items, production export "
                    f"{exported['summary']['scanned_at']}; "
                    f"Haiku 5.5 wrote German from the checked English text, Opus 5.5 checked every item",
          'models': ['claude-haiku-5-5', 'claude-opus-5-5'], 'items': entries}
raw = json.dumps(bundle, ensure_ascii=False, indent=1) + '\n'
dest.write_text(raw)
print(json.dumps({'items': len(entries), 'topics': len({e['topic'] for e in entries}), 'gp': sum(1 for e in entries if items[e['item_id']]['gp']),
                  'source': dict(collections.Counter(f['source'] for f in final)), 'left_out': {'en_wrong': len(summary['en_wrong']),
                  'unchecked': len(summary['unchecked'])}, 'bytes': len(raw.encode()), 'sha256': sha(raw)}, indent=1))
