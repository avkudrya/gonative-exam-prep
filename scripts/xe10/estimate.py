"""XE-10 (docs/phase-4/P4.19-xe10-explanations.md; XE-8's estimate.py, part B only): the money of the wave from the exact counts
(count_tokens), for all items and the Grammar Practice share. Free.

Opus's input is not known before Haiku answers: Opus sees Haiku's verdict and texts (`first`). The b-opus-base count is the exact
input without them; XE-2 measured `first` at 196 tokens per item on average and at most ≈ 373. Expected adds 196, worst adds 400 per
item. The real b-opus file is counted again before it is sent, and the authorization's limit is checked against that exact count.

Output tokens: expected — Opus ≈ 260 per item, Haiku ≈ 700 per item; worst — every request uses its whole max_tokens.

usage: python3 -I scripts/xe10/estimate.py
out:   docs/phase-4/xe10/estimate.json
"""
import json
from pathlib import Path

D = Path('docs/phase-4/xe10')
FIRST_EXPECTED, FIRST_WORST = 196, 400


def step(name, extra_in_expected=0, extra_in_worst=0):
    m = json.loads((D / f'{name}-manifest.json').read_text())
    c = json.loads((D / f'{name}-count.json').read_text())
    assert c['requests_sha256'] == m['requests_sha256'], name
    p = m['price_usd_per_mtok']
    per_item = m['estimate']['expected_output_tokens'] / m['scope']['all']['items']
    out = {'source': m['export']['source']}
    for scope, keep in (('all', lambda r: True), ('grammar_practice', lambda r: r['gp'])):
        rs = [r for r in m['requests'] if keep(r)]
        n = sum(len(r['items']) for r in rs)
        tin = sum(c['per_request'][r['custom_id']] for r in rs)
        worst_out = sum(r['max_tokens'] for r in rs)
        exp = ((tin + n * extra_in_expected) * p['input'] + n * per_item * p['output']) / 1e6
        worst = ((tin + n * extra_in_worst) * p['input'] + worst_out * p['output']) / 1e6
        out[scope] = {'items': n, 'requests': len(rs), 'input_tokens': tin, 'expected_usd': round(exp, 4), 'worst_usd': round(worst, 4)}
    return out


steps = {'b-haiku': step('b-haiku'), 'b-opus': step('b-opus-base', FIRST_EXPECTED, FIRST_WORST)}
summary = {}
for scope in ('all', 'grammar_practice'):
    h, o = steps['b-haiku'][scope], steps['b-opus'][scope]
    summary[scope] = {'items': h['items'], 'expected_usd': round(h['expected_usd'] + o['expected_usd'], 2),
                      'worst_usd': round(h['worst_usd'] + o['worst_usd'], 2)}
(D / 'estimate.json').write_text(json.dumps({'format': 'xe10-estimate/1', 'first_tokens_per_item': {'expected': FIRST_EXPECTED, 'worst': FIRST_WORST},
                                             'steps': steps, 'summary': summary}, indent=1) + '\n')
print(json.dumps({'steps': steps, 'summary': summary}, indent=1))
