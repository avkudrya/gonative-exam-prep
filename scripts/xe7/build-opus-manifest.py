"""XE-7 (docs/phase-4/P4.16-xe7-explanations.md): Opus 5.5 on the 102 items WG's bank revision rv4 edits. Built before rv4 is applied:
the SELECT-only export (tmp/xe7/items.json, topics.json) plus rv4's after state from its pinned bundle (after_payload, after_hash; rv4 has
no spec updates). The expected after state goes to tmp/xe7/after-items.json; check-after.py compares it with an export taken after rv4
before anything is sent. XE-4's settings and item views (Batches, adaptive thinking, effort medium, 20 items of one topic per request,
max_tokens 1 500 + 600 per item, at most 12 000); each item also carries WG's note on the edit. Sends nothing.

usage: python3 -I scripts/xe7/build-opus-manifest.py
out:   tmp/xe7/opus-requests.jsonl, tmp/xe7/after-items.json (bank content, not in Git), docs/phase-4/xe7/opus-manifest.json
"""
import hashlib, json
from pathlib import Path

MODEL, CHUNK, EFFORT = 'claude-opus-5-5', 20, 'medium'
PRICE = {'input': 2, 'output': 10}
cap = lambda n: min(12000, 1500 + 600 * n)
NOTHING = '(nothing: the gap stays empty)'
sha = lambda b: hashlib.sha256(b).hexdigest()
raw = Path('tmp/xe7/bank-revision-v4.json').read_bytes()
scope = json.loads(Path('docs/phase-4/xe7/scope.json').read_text())
assert sha(raw) == scope['rv4_bundle_sha256'], 'rv4 bundle differs from its pin'
rv4 = {u['id']: u for u in json.loads(raw)['item_updates']}
assert not json.loads(raw)['spec_updates']
exported = json.loads(Path('tmp/xe7/items.json').read_text())
topics = {t['slug']: t for t in json.loads(Path('tmp/xe7/topics.json').read_text())['topics']}
prompt = Path('scripts/xe7/prompts/opus-review.md').read_text()

items = []
for i in exported['items']:
    u = rv4[i['id']]
    assert i['content_hash'] in (u['before_hash'], u['after_hash']), i['id']
    items.append({**i, 'payload': u['after_payload'], 'content_hash': u['after_hash'], 'wg_reason': u['reason']})
Path('tmp/xe7/after-items.json').write_text(json.dumps({'format': 'xe7-after-items/1', 'rv4_bundle_sha256': scope['rv4_bundle_sha256'], 'items': items}, ensure_ascii=False, indent=1))

def view(i):
    p, ex = i['payload'], i['explanations'] or {}
    teacher = ex['ru']['text'] if ex.get('ru', {}).get('provenance') == 'imported:mnemonic' else None
    current = {k: ex[k]['text'] for k in ('en', 'ru', 'uk')} if all(k in ex for k in ('en', 'ru', 'uk')) else None
    base = {'id': i['id'], 'type': i['type'], 'cefr': i['cefr']}
    extra = {'teacher_ru': teacher, 'current': current, 'edit': i['wg_reason']}
    t = i['type']
    if t == 'multiple_choice':
        texts = {o['id']: o['text'] for o in p['options']}
        v = {'task': p.get('stem') or 'Choose the correct option.', 'options': [o['text'] for o in p['options']], 'multi_select': bool(p.get('multi_select')),
             'key': [texts[c] for c in p['correct']]}
    elif t == 'gap_choice':
        v = {'task': p['text'], 'options': [{'gap': g['id'], 'options': g['options']} for g in p['gaps']], 'key': [{'gap': g['id'], 'answer': g['correct']} for g in p['gaps']]}
    elif t == 'gap_fill':
        v = {'task': p['text'], 'key': [({'gap': g['id'], 'answer': g['accepted'][0], 'accepted': g['accepted'][1:], **({'empty_ok': True} if g.get('allow_empty') else {})}
                                          if g['accepted'] else {'gap': g['id'], 'answer': NOTHING, 'accepted': []}) for g in p['gaps']]}
    elif t == 'ordering':
        v = {'task': 'Put the words in order.', 'options': p['tokens'], 'key': p['accepted'][0], 'accepted': p['accepted'][1:]}
    elif t == 'error_correction':
        e = p['errors'][0]
        v = {'task': p['text'], 'mistake': p['text'][e['span'][0]:e['span'][1]], 'key': e['corrections'][0], 'accepted': e['corrections'][1:]}
    elif t == 'transformation':
        v = {'task': p['source'], 'instruction': str(p['task']).replace('_', ' '), 'constraint': p.get('constraint'), 'key': p['accepted'][0], 'accepted': p['accepted'][1:]}
    elif t == 'word_forms':
        v = {'task': f"Give the forms of '{p['base']}': " + ', '.join(f['key'].replace('_', ' ') for f in p['fields']) + '.', 'base': p['base'],
             'key': [{'form': f['key'].replace('_', ' '), 'answer': f['accepted'][0], 'accepted': f['accepted'][1:]} for f in p['fields']]}
    else:
        raise SystemExit(f'unexpected type {t}')
    return {**base, **v, **extra}

S = {'type': 'string'}
schema = {'type': 'object', 'additionalProperties': False, 'required': ['results'], 'properties': {'results': {'type': 'array', 'items': {
    'type': 'object', 'additionalProperties': False,
    'required': ['id', 'key_ok', 'key_reason', 'accepted_missing', 'action', 'teacher_ru_ok', 'current_correct', 'problem', 'en', 'ru', 'uk'],
    'properties': {'id': {'type': 'integer'}, 'key_ok': {'type': 'boolean'}, 'key_reason': S, 'accepted_missing': {'type': 'array', 'items': S},
                   'action': {'type': 'string', 'enum': ['keep', 'fix', 'reject']}, 'teacher_ru_ok': {'type': 'string', 'enum': ['ok', 'wrong', 'none']},
                   'current_correct': {'type': 'boolean'}, 'problem': S, 'en': S, 'ru': S, 'uk': S}}}}}

by_topic = {}
for i in sorted(items, key=lambda x: x['id']):
    by_topic.setdefault(i['topic'], []).append(i)
lines, requests = [], []
for slug in sorted(by_topic):
    t = topics[slug]
    assert t['spec'], slug
    spec = f"Topic: {slug} (CEFR {'-'.join(t['cefr'])}), specification version {t['spec']['version']}:\n" + json.dumps(t['spec']['spec'], ensure_ascii=False, separators=(',', ':')) \
        + '\n\nThis specification did not change; the items were edited.'
    group = by_topic[slug]
    for n in range(0, len(group), CHUNK):
        chunk = group[n:n + CHUNK]
        cid = f'xe7o-{slug}'[:58] + f'-{n // CHUNK + 1:02d}'
        body = f'Items ({len(chunk)}):\n' + json.dumps([view(x) for x in chunk], ensure_ascii=False, separators=(',', ':'))
        params = {'model': MODEL, 'max_tokens': cap(len(chunk)), 'thinking': {'type': 'adaptive'}, 'output_config': {'effort': EFFORT, 'format': {'type': 'json_schema', 'schema': schema}},
                  'system': prompt, 'messages': [{'role': 'user', 'content': [{'type': 'text', 'text': spec}, {'type': 'text', 'text': body}]}]}
        lines.append(json.dumps({'custom_id': cid, 'params': params}, ensure_ascii=False, separators=(',', ':')))
        requests.append({'custom_id': cid, 'topic': slug, 'items': [x['id'] for x in chunk], 'with_current': sum(1 for x in chunk if view(x)['current']),
                         'max_tokens': cap(len(chunk))})
jsonl = '\n'.join(lines) + '\n'
Path('tmp/xe7/opus-requests.jsonl').write_text(jsonl)
n = len(items)
manifest = {'format': 'xe7-manifest/1', 'step': 'XE-7 (Opus on the items rv4 edits)', 'model': MODEL, 'batches': True, 'thinking': 'adaptive', 'effort': EFFORT,
            'chunk': CHUNK, 'no_pilot': True, 'rv4_bundle_sha256': scope['rv4_bundle_sha256'], 'export': {'exported_at': exported['exported_at'], 'edited_state': 'before_rv4'},
            'prompt_file': 'scripts/xe7/prompts/opus-review.md', 'prompt_sha256': sha(prompt.encode()), 'requests_sha256': sha(jsonl.encode()),
            'requests_file': 'tmp/xe7/opus-requests.jsonl', 'scope': {'items': n, 'requests': len(requests), 'with_current_texts': sum(r['with_current'] for r in requests)},
            'price_usd_per_mtok': PRICE, 'estimate': {'expected_output_tokens': n * 260, 'worst_output_tokens': sum(r['max_tokens'] for r in requests)}, 'requests': requests}
Path('docs/phase-4/xe7/opus-manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + '\n')
print(json.dumps({k: manifest[k] for k in ('scope', 'requests_sha256')}))
