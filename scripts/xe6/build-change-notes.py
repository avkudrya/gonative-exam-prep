"""XE-6.0 (docs/phase-4/P4.15-xe6-explanations.md): what changed in each part-A topic since our texts were reviewed.

Part A items have texts reviewed against an earlier spec version (the version our bundle pinned); WG's rounds N5, C1, C1p2 and
C1v gave the topic one or more new versions. Each WG spec patch (format gs-spec-patch/v1) raises a version by one and carries a
short `reason`. The note for a topic is the chain of reasons from our version to the version production serves now, plus the
spec sections each patch touched (review-only sections left out, as ReferenceBuilder::spec() leaves them out). The chain must be
complete: one patch per version step, ending at production's version.

usage: python3 -I scripts/xe6/build-change-notes.py <worksheet-generator>
in:    tmp/xe6/items.json, tmp/xe6/topics.json (export-items.php), MultiAdmin bundles explanations-xe{1..5}.json
out:   docs/phase-4/xe6/change-notes.json
"""
import json, sys
from pathlib import Path

wg = Path(sys.argv[1]) / 'docs/phase-2'
MA = Path('/Users/avkudrya/Documents/Projects/My/MultiVerse/MultiAdmin/resources/data/edu')
ROUNDS = {'grammar-n5/patches': 'N5', 'grammar-c1/patches': 'C1', 'grammar-c1/p2/patches': 'C1p2', 'grammar-c1/topup3/patches': 'C1v'}
REVIEW_ONLY = ('format', 'coverage_notes', 'terminology')

wave = {}
for w in ('xe1', 'xe2', 'xe3', 'xe4', 'xe5'):
    for e in json.loads((MA / f'explanations-{w}.json').read_text())['items']:
        wave[e['item_id']] = e['spec_version']
items = [i for i in json.loads(Path('tmp/xe6/items.json').read_text())['items'] if i['part'] == 'A']
now = {t['slug']: t['spec']['version'] for t in json.loads(Path('tmp/xe6/topics.json').read_text())['topics'] if t['spec']}

patches = {}
for folder, rnd in ROUNDS.items():
    for f in sorted((wg / folder).glob('*.json')):
        p = json.loads(f.read_text())
        assert p['format'] == 'gs-spec-patch/v1', f
        key = (p['topic'], p['base_version'])
        assert key not in patches, f'two patches for {key}'
        sections = sorted({o['path'].split('/')[1] for o in p['operations']} - set(REVIEW_ONLY))
        patches[key] = {'round': rnd, 'file': str(f.relative_to(wg.parent.parent)), 'from': p['base_version'], 'to': p['base_version'] + 1,
                        'cefr': [p['cefr_before'], p['cefr_after']], 'reason': p['reason'], 'sections': sections}

notes = {}
for topic in sorted({i['topic'] for i in items}):
    ours = sorted({wave[i['id']] for i in items if i['topic'] == topic})
    assert len(ours) == 1, f'{topic}: texts reviewed against several versions {ours}'
    chain, v = [], ours[0]
    while v < now[topic]:
        p = patches.get((topic, v))
        assert p, f'{topic}: no WG patch from version {v}'
        chain.append(p)
        v += 1
    lines = [f"v{p['from']} -> v{p['to']} (WG round {p['round']}; CEFR range {'-'.join(p['cefr'][0])} -> {'-'.join(p['cefr'][1])}): {p['reason']}"
             f" Sections changed: {', '.join(p['sections']) or 'none shown to you'}." for p in chain]
    notes[topic] = {'reviewed_against': ours[0], 'now': now[topic], 'items': sum(1 for i in items if i['topic'] == topic),
                    'patches': [{k: p[k] for k in ('round', 'file', 'from', 'to')} for p in chain],
                    'note': f"Our texts were reviewed against version {ours[0]}; the specification above is version {now[topic]}. Changes since then:\n"
                            + '\n'.join(f'- {l}' for l in lines)}

out = Path('docs/phase-4/xe6')
out.mkdir(parents=True, exist_ok=True)
(out / 'change-notes.json').write_text(json.dumps({'format': 'xe6-change-notes/1', 'topics': notes}, ensure_ascii=False, indent=1) + '\n')
for t, n in notes.items():
    print(f"{t:28} v{n['reviewed_against']}->v{n['now']} items={n['items']} patches={[p['round'] for p in n['patches']]}")
