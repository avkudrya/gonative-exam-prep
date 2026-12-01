#!/usr/bin/env python3
"""XE-8 step c (docs/phase-4/P4.17-xe8-explanations.md): Opus 5.5 on the three items WG's bank revision rv6 edited after XE-8's
first results (worksheet-generator docs/phase-2/bank-revision-v6/README.md): 1949 weave and 2126 shine accept weaved / shined
again (their content is again the Mnemonic original), 50659 got 'yesterday's'. Same settings, schema and topic spec as a-opus.

  request 1 (1949, 2126): a-opus's prompt; `current` = their earlier XE-2 texts, `edit` = the forms before and after rv6;
  request 2 (50659):      XE-7's prompt for edited items (the spec did not change), `current` null, `edit` = WG's rv6 reason.

Built from the SELECT-only export after rv6 (tmp/xe8/items.json); each item's hash must be the one WG named. Sends nothing.

usage: python3 -I scripts/xe8/build-c-opus.py
out:   tmp/xe8/c-opus-requests.jsonl (bank content, not in Git), docs/phase-4/xe8/c-opus-manifest.json
"""
import hashlib, json
from pathlib import Path

RV6 = {1949: '01a876f5', 2126: 'ef60ed72', 50659: '06e5e0b7'}
WG_REASON = {
    1949: "Moved from past-simple to irregular-verbs; level B1 -> B2. After a later editors' revision the item accepts 'weaved' again "
          "(the word_forms task gives no context): past wove -> wove / weaved; past participle woven -> woven / weaved.",
    2126: "Moved from past-simple to irregular-verbs; level B1 -> A2. After a later editors' revision the item accepts 'shined' again "
          "(the word_forms task gives no context): past shone -> shone / shined; past participle shone -> shone / shined.",
    50659: "Context rewritten: 'During the family breakfast' -> 'During yesterday's family breakfast', so the habit present 'flings' "
           "no longer fits and 'flung' is the only answer.",
}
cap = lambda n: min(12000, 1500 + 600 * n)
sha = lambda s: hashlib.sha256(s.encode()).hexdigest()
items = {i['id']: i for i in json.loads(Path('tmp/xe8/items.json').read_text())['items']}
for i, h in RV6.items():
    assert items[i]['content_hash'].startswith(h), (i, items[i]['content_hash'])
a = json.loads(Path('tmp/xe8/a-opus-requests.jsonl').read_text().splitlines()[0])['params']
spec = a['messages'][0]['content'][0]
assert spec['text'].startswith('Topic: irregular-verbs')
xe7_prompt = Path('scripts/xe7/prompts/opus-review.md').read_text()


def view(i):
    p, ex = i['payload'], i['explanations'] or {}
    base = {'id': i['id'], 'type': i['type'], 'cefr': i['cefr']}
    current = {k: ex[k]['text'] for k in ('en', 'ru', 'uk')} if all(k in ex for k in ('en', 'ru', 'uk')) else None
    extra = {'teacher_ru': None, 'current': current, 'edit': WG_REASON[i['id']]}
    if i['type'] == 'word_forms':
        v = {'task': f"Give the forms of '{p['base']}': " + ', '.join(f['key'].replace('_', ' ') for f in p['fields']) + '.', 'base': p['base'],
             'key': [{'form': f['key'].replace('_', ' '), 'answer': f['accepted'][0], 'accepted': f['accepted'][1:]} for f in p['fields']]}
    else:
        assert i['type'] == 'gap_fill'
        v = {'task': p['text'], 'key': [{'gap': g['id'], 'answer': g['accepted'][0], 'accepted': g['accepted'][1:]} for g in p['gaps']]}
    return {**base, **v, **extra}


groups = [('xe8c-irregular-verbs-forms', a['system'], [1949, 2126]), ('xe8c-irregular-verbs-edited', xe7_prompt, [50659])]
lines, requests = [], []
for cid, system, ids in groups:
    views = [view(items[i]) for i in ids]
    params = {'model': a['model'], 'max_tokens': cap(len(ids)), 'thinking': a['thinking'], 'output_config': a['output_config'], 'system': system,
              'messages': [{'role': 'user', 'content': [spec, {'type': 'text', 'text': f'Items ({len(ids)}):\n{json.dumps(views, ensure_ascii=False)}'}]}]}
    lines.append(json.dumps({'custom_id': cid, 'params': params}, ensure_ascii=False))
    requests.append({'custom_id': cid, 'topic': 'irregular-verbs', 'gp': ids == [50659], 'items': ids, 'max_tokens': cap(len(ids)),
                     'prompt_sha256': sha(system)})
jsonl = '\n'.join(lines) + '\n'
Path('tmp/xe8/c-opus-requests.jsonl').write_text(jsonl)
manifest = {'format': 'xe8-manifest/1', 'step': 'c-opus', 'model': a['model'], 'batches': True, 'thinking': 'adaptive', 'effort': a['output_config']['effort'],
            'no_pilot': True, 'submit': 'only under docs/phase-4/xe8/c-opus-authorization.json', 'rv6_hashes': RV6,
            'prompt_file': 'scripts/xe8/prompts/a-opus-review.md + scripts/xe7/prompts/opus-review.md', 'prompt_sha256': sha(a['system'] + xe7_prompt),
            'requests_sha256': sha(jsonl), 'requests_file': 'tmp/xe8/c-opus-requests.jsonl',
            'scope': {'all': {'items': 3, 'requests': 2}}, 'price_usd_per_mtok': {'input': 2, 'output': 10},
            'estimate': {'expected_output_tokens': 3 * 260, 'worst_output_tokens': sum(r['max_tokens'] for r in requests)}, 'requests': requests}
Path('docs/phase-4/xe8/c-opus-manifest.json').write_text(json.dumps(manifest, indent=1) + '\n')
print(manifest['requests_sha256'][:8], manifest['estimate'])
