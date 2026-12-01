"""XE-8 part A (docs/phase-4/P4.17-xe8-explanations.md): the small rerun of the part-A items Opus returned nothing for (a-opus-checked.json
`not_returned`), as XE-2's opus2: the same requests (prompt, topic spec, change note, item views, settings), only those items,
10 per request. Sends nothing.

usage: python3 -I scripts/xe8/build-a-opus2.py
out:   tmp/xe8/a-opus2-requests.jsonl, docs/phase-4/xe8/a-opus2-manifest.json
"""
import hashlib, json
from pathlib import Path

CHUNK = 10
cap = lambda n: min(12000, 1500 + 600 * n)
base = json.loads(Path('docs/phase-4/xe8/a-opus-manifest.json').read_text())
raw = Path(base['requests_file']).read_text()
assert hashlib.sha256(raw.encode()).hexdigest() == base['requests_sha256'], 'a-opus request file differs from its manifest'
todo = set(json.loads(Path('tmp/xe8/a-opus-checked.json').read_text())['not_returned'])
meta = {r['custom_id']: r for r in base['requests']}
lines, requests = [], []
for line in raw.splitlines():
    r = json.loads(line)
    spec, body = r['params']['messages'][0]['content']
    views = [v for v in json.loads(body['text'].split('\n', 1)[1]) if v['id'] in todo]
    for n in range(0, len(views), CHUNK):
        part = views[n:n + CHUNK]
        cid = r['custom_id'].replace('xe8a-', 'xe8r-', 1) + f'-{n // CHUNK + 1}'
        params = {**r['params'], 'max_tokens': cap(len(part)),
                  'messages': [{'role': 'user', 'content': [spec, {'type': 'text', 'text': f'Items ({len(part)}):\n' + json.dumps(part, ensure_ascii=False, separators=(',', ':'))}]}]}
        lines.append(json.dumps({'custom_id': cid, 'params': params}, ensure_ascii=False, separators=(',', ':')))
        m = meta[r['custom_id']]
        requests.append({'custom_id': cid, 'topic': m['topic'], 'gp': m['gp'], 'items': [v['id'] for v in part], 'max_tokens': cap(len(part))})
assert sum(len(r['items']) for r in requests) == len(todo), 'not every item found'
jsonl = '\n'.join(lines) + '\n'
Path('tmp/xe8/a-opus2-requests.jsonl').write_text(jsonl)
n = len(todo)
manifest = {'format': 'xe8-manifest/1', 'step': 'a-opus2', 'model': base['model'], 'batches': True, 'thinking': 'adaptive', 'effort': base['effort'],
            'chunk': CHUNK, 'no_pilot': True, 'submit': 'only under docs/phase-4/xe8/a-opus2-authorization.json',
            'base_requests_sha256': base['requests_sha256'], 'prompt_file': base['prompt_file'], 'prompt_sha256': base['prompt_sha256'],
            'requests_sha256': hashlib.sha256(jsonl.encode()).hexdigest(), 'requests_file': 'tmp/xe8/a-opus2-requests.jsonl',
            'scope': {'items': n, 'requests': len(requests)}, 'price_usd_per_mtok': base['price_usd_per_mtok'],
            'estimate': {'expected_output_tokens': n * 260, 'worst_output_tokens': sum(r['max_tokens'] for r in requests)}, 'requests': requests}
Path('docs/phase-4/xe8/a-opus2-manifest.json').write_text(json.dumps(manifest, indent=1) + '\n')
print(json.dumps({k: manifest[k] for k in ('scope', 'requests_sha256')}))
