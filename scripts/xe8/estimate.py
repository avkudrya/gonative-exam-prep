"""XE-8 (docs/phase-4/P4.17-xe8-explanations.md; copy of XE-6's estimate.py): the money of the wave from the exact counts (count_tokens), for part A, part B
and the Grammar Practice share of each. Free.

Part B's Opus input is not known before Haiku answers: Opus sees Haiku's verdict and texts (`first`). The b-opus-base count is the
exact input without them; XE-2 measured `first` at 196 tokens per item on average (493 characters at 2.52 characters per token) and
at most 939 characters (≈ 373 tokens). Expected adds 196, worst adds 400 per item. The real b-opus file is counted again before it is
sent, and the authorization's limit is checked against that exact count.

Output tokens: expected — XE-1.2b / XE-2 Opus ≈ 260 per item (XE-4, mostly keep, 136), XE-2 Haiku ≈ 700 per item; worst — every
request uses its whole max_tokens.

usage: python3 -I scripts/xe8/estimate.py
out:   docs/phase-4/xe8/estimate.json
"""
import json
from pathlib import Path

D = Path('docs/phase-4/xe8')
FIRST_EXPECTED, FIRST_WORST = 196, 400


def part(step, extra_in_expected=0, extra_in_worst=0):
    m = json.loads((D / f'{step}-manifest.json').read_text())
    c = json.loads((D / f'{step}-count.json').read_text())
    assert c['requests_sha256'] == m['requests_sha256'], step
    p = m['price_usd_per_mtok']
    per_item = m['estimate']['expected_output_tokens'] / m['scope']['all']['items']
    out = {}
    for name, keep in (('all', lambda r: True), ('grammar_practice', lambda r: r['gp'])):
        rs = [r for r in m['requests'] if keep(r)]
        n = sum(len(r['items']) for r in rs)
        tin = sum(c['per_request'][r['custom_id']] for r in rs)
        worst_out = sum(r['max_tokens'] for r in rs)
        exp = ((tin + n * extra_in_expected) * p['input'] + n * per_item * p['output']) / 1e6
        worst = ((tin + n * extra_in_worst) * p['input'] + worst_out * p['output']) / 1e6
        out[name] = {'items': n, 'requests': len(rs), 'input_tokens': tin, 'expected_usd': round(exp, 2), 'worst_usd': round(worst, 2)}
    return out


steps = {'a-opus': part('a-opus'), 'b-haiku': part('b-haiku'), 'b-opus': part('b-opus-base', FIRST_EXPECTED, FIRST_WORST)}
summary = {}
for scope in ('all', 'grammar_practice'):
    a = steps['a-opus'][scope]
    b = [steps['b-haiku'][scope], steps['b-opus'][scope]]
    summary[scope] = {
        'A': {'items': a['items'], 'expected_usd': a['expected_usd'], 'worst_usd': a['worst_usd']},
        'B': {'items': b[0]['items'], 'expected_usd': round(sum(x['expected_usd'] for x in b), 2), 'worst_usd': round(sum(x['worst_usd'] for x in b), 2)},
    }
    summary[scope]['A+B'] = {k: round(summary[scope]['A'][k] + summary[scope]['B'][k], 2) for k in ('items', 'expected_usd', 'worst_usd')}
(D / 'estimate.json').write_text(json.dumps({'format': 'xe8-estimate/1', 'first_tokens_per_item': {'expected': FIRST_EXPECTED, 'worst': FIRST_WORST},
                                             'steps': steps, 'summary': summary}, indent=1) + '\n')
print(json.dumps({'steps': steps, 'summary': summary}, indent=1))
