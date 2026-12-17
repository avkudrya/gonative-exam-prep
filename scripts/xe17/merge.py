#!/usr/bin/env python3
"""XE-17 (docs/phase-4/P4.26-xe17-explanations-pt.md): the final Brazilian Portuguese text per item from Haiku's draft and Opus's check.
XE-15's merge (scripts/xe15/merge.py) for pt; the flags follow the WG Portuguese glossary (docs/plan/portuguese-glossary.md).

- Opus `keep`: Haiku's text; `fix`: Opus's text; `en_wrong`: no Portuguese text (the English one goes back for repair, the item is not in the bundle).
- An item Opus did not return (failed or cut-off request, item left out) is listed under `unchecked` for a rerun; it is not in the bundle.
- Mechanical flags (never silent): empty or untrimmed text, over 300 characters, an English quote of `en` missing in `pt`, European
  forms (the 2c-7 list: facto, registo, contacto, «estar a + infinitive», …), «tu/teu/contigo/vós» or «o senhor», adjectives that may give
  the learner a gender (sozinho, cansado, pronto, … ; «você está/fica + -o/-a»), English tense names translated into Portuguese
  (presente simples, passado contínuo, …), Cyrillic letters. Flags are listed for reading; they do not change a text by themselves.

usage: python3 -I scripts/xe17/merge.py
in:    tmp/xe17/export.json, tmp/xe17/pt-haiku-results.jsonl, tmp/xe17/pt-opus-pilot-results.jsonl, tmp/xe17/pt-opus*-results.jsonl
out:   tmp/xe17/final-pt.json (texts, not in Git), docs/phase-4/xe17/merge-summary.json (counts and item ids, no texts)
"""
import collections, json, re
from pathlib import Path

T, D = Path('tmp/xe17'), Path('docs/phase-4/xe17')
items = {i['id']: i for i in json.loads((T / 'export.json').read_text())['items']
         if i['locales']['pt'] == 'none' and i['locales']['en'] == 'current'}


def results(path):
    out, holds = {}, []
    for line in path.read_text().splitlines():
        r = json.loads(line)
        if r['result']['type'] != 'succeeded' or r['result']['message']['stop_reason'] != 'end_turn':
            holds.append(r['custom_id']); continue
        text = ''.join(c.get('text', '') for c in r['result']['message']['content'] if c['type'] == 'text')
        try:
            rows = json.loads(text)['results']
        except (json.JSONDecodeError, KeyError, TypeError):
            holds.append(r['custom_id']); continue
        for row in rows:
            if row.get('id') in items:
                out[row['id']] = row
    return out, holds


haiku, haiku_holds = results(T / 'pt-haiku-results.jsonl')
opus, opus_holds = {}, []
for step in ('pt-opus-pilot', 'pt-opus', 'pt-opus-a', 'pt-opus-b', 'pt-opus-rerun'):
    p = T / f'{step}-results.jsonl'
    if p.exists():
        got, holds = results(p)
        assert not set(got) & set(opus), f'{step}: an item checked twice'
        opus.update(got); opus_holds += holds

# A quote opens after a space, a bracket or the start and may hold apostrophes inside words ('wasn't', 'o'clock').
QUOTE = re.compile(r"(?:^|(?<=[\s(\[/—–-]))'((?:[^']|'(?=[A-Za-z]))+?)'(?![A-Za-z])")
QUOTED = re.compile(r"'[^']*'")
EUROPEAN = re.compile(r"\b(ecrã|autocarro|comboio|pequeno-almoço|telemóvel|facto|equipa\b|frigorífico|casa de banho|rapariga|miúd[oa]|sumo|"
                      r"fixe\b|montra|contacto|registo|connosco|camião|ficheiro|utilizador|chávena|gelado|camisola|sítio|ementa|"
                      r"autoestrada|apanhar|conduzir|castanho|bilheteira|aldeia|aborrec\w*|guitarra|óptim\w*|acç\w*|direcç\w*|(?!infecç|convicç|ficç|fricç|detecç|sucç)\w*cç\w*|"
                      r"\w*ónic\w*|\w*ómic\w*|\w*émic\w*|prémio|ténis|bebé|génio|fenómeno|anónim\w*|económic\w*|académic\w*)", re.I)
EUROPEAN_A = re.compile(r"\b(estar|estou|está|estás|estava|estão|ficar|andar|continuar) a \w+r\b", re.I)
TU = re.compile(r"\b([Tt]u|[Tt]eu|[Tt]ua|[Tt]eus|[Tt]uas|[Cc]ontigo|ti|[Vv]ós|[Vv]osso|[Vv]ossa|o senhor|a senhora)\b")  # 'TI' = IT, not 'ti'
GENDERED = re.compile(r"\b(sozinh[oa]s?|cansad[oa]s?|pront[oa]s?|preocupad[oa]s?|obrigad[oa]s?|confus[oa]s?|cert[oa]s? de que|"
                      r"você (está|estiver|fica|ficar|ficou|é|for|foi|estava|parece) \w+[oa]s?\b)", re.I)
TENSE_PT = re.compile(r"\b(presente|passado|pretérito|futuro) (simples|contínuo|perfeito|progressivo|composto)\b", re.I)
CYRILLIC = re.compile(r'[Ѐ-ӿ]')
# The prompt names tenses in English ('o Present Simple'); Opus fixed 'presente simples' in the pilot but kept ten such names in the
# rest: renamed here, listed under `normalised`.
TENSE_EN = {'passado simples': 'Past Simple', 'presente simples': 'Present Simple', 'presente contínuo': 'Present Continuous'}
TENSE_FIX = re.compile(r'\b(passado simples|presente simples|presente contínuo)\b', re.I)
final, unchecked, en_wrong, normalised, flags = {}, [], [], [], collections.defaultdict(list)
actions = collections.Counter()
for iid in sorted(items):
    o = opus.get(iid)
    if o is None:
        unchecked.append(iid); continue
    actions[o['action']] += 1
    if o['action'] == 'en_wrong':
        en_wrong.append({'id': iid, 'problem': o['problem']}); continue
    pl = o['pt'] if o['action'] == 'fix' else (haiku.get(iid) or {}).get('pt', '')
    if o['action'] == 'keep' and iid not in haiku:
        unchecked.append(iid); continue
    fixed = TENSE_FIX.sub(lambda m: TENSE_EN[m.group(0).lower()], pl)
    if fixed != pl:
        normalised.append(iid); pl = fixed
    final[iid] = {'id': iid, 'pt': pl, 'source': 'opus' if o['action'] == 'fix' else 'haiku', 'problem': o['problem']}
    en = items[iid]['en']['text']
    plain = QUOTED.sub("''", pl)  # Portuguese words only: English quotes may hold 'tu', 'metro'.
    if not pl.strip() or pl != pl.strip():
        flags['empty_or_untrimmed'].append(iid)
    if len(pl) > 300:
        flags['over_300'].append(iid)
    missing = [q for q in QUOTE.findall(en) if q not in pl and q.lower() not in pl.lower()]
    if missing:
        flags['quote_missing'].append(iid)
    if EUROPEAN.search(plain) or EUROPEAN_A.search(plain):
        flags['european'].append(iid)
    if TU.search(plain):
        flags['tu_or_formal'].append(iid)
    if GENDERED.search(plain):
        flags['gendered'].append(iid)
    if TENSE_PT.search(plain):
        flags['tense_in_portuguese'].append(iid)
    if CYRILLIC.search(pl):
        flags['cyrillic'].append(iid)

(T / 'final-pt.json').write_text(json.dumps({'items': list(final.values())}, ensure_ascii=False, indent=1) + '\n')
summary = {'format': 'xe17-merge/1', 'items': len(items), 'haiku_returned': len(haiku), 'haiku_holds': haiku_holds,
           'opus_checked': len(opus), 'opus_holds': opus_holds, 'actions': dict(actions), 'final': len(final),
           'source': dict(collections.Counter(f['source'] for f in final.values())), 'unchecked': unchecked, 'en_wrong': en_wrong, 'normalised': normalised,
           'flags': {k: v for k, v in sorted(flags.items())}}
(D / 'merge-summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=1) + '\n')
print(json.dumps({k: (v if not isinstance(v, (list, dict)) or k in ('actions', 'source') else (len(v) if isinstance(v, list) else {a: len(b) for a, b in v.items()}))
                  for k, v in summary.items()}, ensure_ascii=False, indent=1))
