#!/usr/bin/env python3
"""XE-19 (docs/phase-4/P4.28-xe19-explanations-de.md): the final German text per item from Haiku's draft and Opus's check.
XE-17's merge (scripts/xe17/merge.py) for de; the flags follow the WG German glossary (worksheet-generator docs/plan/german-glossary.md).

- Opus `keep`: Haiku's text; `fix`: Opus's text; `en_wrong`: no German text (the English one goes back for repair, the item is not in the bundle).
- An item Opus did not return (failed or cut-off request, item left out) is listed under `unchecked` for a rerun; it is not in the bundle.
- Mechanical flags (never silent): empty or untrimmed text, over 300 characters, the English text itself, an English quote of `en` missing
  in `de`, the polite «Sie / Ihnen / Ihr» in mid-sentence or «<verb>en Sie», gender marks or gendered learner nouns («Schüler(in)»,
  «*innen», «:innen», «-Innen»), Swiss «ss» for «ß» or «daß», German tense names (Präsens, Präteritum, Perfekt outside «Partizip
  Perfekt», Plusquamperfekt, Futur, Verlaufsform), «Substantiv» (the glossary says «Nomen»), an English tense name with «der / die / den»
  (the glossary makes them neuter), German quotation marks, Cyrillic letters. Flags are listed for reading; they do not change a text.

usage: python3 -I scripts/xe19/merge.py
in:    tmp/xe19/export.json, tmp/xe19/de-haiku-results.jsonl, tmp/xe19/de-opus-pilot-results.jsonl, tmp/xe19/de-opus*-results.jsonl
out:   tmp/xe19/final-de.json (texts, not in Git), docs/phase-4/xe19/merge-summary.json (counts and item ids, no texts)
"""
import collections, json, re
from pathlib import Path

T, D = Path('tmp/xe19'), Path('docs/phase-4/xe19')
items = {i['id']: i for i in json.loads((T / 'export.json').read_text())['items']
         if i['locales']['de'] == 'none' and i['locales']['en'] == 'current'}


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


haiku, haiku_holds = results(T / 'de-haiku-results.jsonl')
opus, opus_holds = {}, []
for step in ('de-opus-pilot', 'de-opus', 'de-opus-a', 'de-opus-b', 'de-opus-rerun'):
    p = T / f'{step}-results.jsonl'
    if p.exists():
        got, holds = results(p)
        assert not set(got) & set(opus), f'{step}: an item checked twice'
        opus.update(got); opus_holds += holds

# A quote opens after a space, a bracket or the start and may hold apostrophes inside words ('wasn't', 'o'clock').
QUOTE = re.compile(r"(?:^|(?<=[\s(\[/—–-]))'((?:[^']|'(?=[A-Za-z]))+?)'(?![A-Za-z])")
QUOTED = re.compile(r"'(?:[^']|'(?=[A-Za-z]))*'")
POLITE = re.compile(r"\b(Sie|Ihnen|Ihr|Ihre|Ihrem|Ihren|Ihrer|Ihres)\b")
POLITE_IMPERATIVE = re.compile(r"\b[A-ZÄÖÜ]\w*en Sie\b")
GENDER = re.compile(r"\w+(?:\*|:|_)innen\b|\w+Innen\b|\b(?:Schüler|Lerner)(?:in|innen)?\b|\w/-?in\b")
SWISS = re.compile(r"\b(daß|gross\w*|grösse\w*|Grösse\w*|Strasse\w*|heisst|weiss|ausser\w*|Fuss|schliesslich|bloss|draussen|Spass|"
                   r"gemäss|\w*mässig\w*|Gruss|beisst)\b", re.I)
TENSE_DE = re.compile(r"\b(Präsens|Präteritum|Plusquamperfekt|Futur(?:\s(?:I{1,2}|[12]))?|Verlaufsform|(?<!Partizip )(?<!Partizip-)Perfekt)(?!\w)")
SUBSTANTIV = re.compile(r"\bSubstantiv\w*")
TENSE_GENDER = re.compile(r"\b(der|die|den) (Present|Past|Future|Zero|First|Second|Third|Mixed) (Simple|Continuous|Perfect|Conditional)\b"
                          r"(?![\s-]*(Continuous|Form|Satz|Sätze|Verb|Struktur|Konstruktion))")
GERMAN_QUOTES = re.compile(r'[„“”»«]')
# The glossary makes English tense names neuter ('das Third Conditional'); Haiku wrote some as masculine ('den Third Conditional',
# 'steht der Past Simple') and Opus kept them: nominative / accusative der / den -> das, listed under `normalised`.
TENSE_NEUTER = re.compile(TENSE_GENDER.pattern)
# Texts edited by hand after reading (docs/phase-4/P4.28 §5), source 'manual'.
MANUAL = json.loads((D / 'manual-edits.json').read_text())['items'] if (D / 'manual-edits.json').exists() else {}
CYRILLIC = re.compile(r'[Ѐ-ӿ]')


def polite(plain):
    for m in POLITE.finditer(plain):
        before = plain[:m.start()].rstrip()
        if before and before[-1] not in '.!?:„"':
            return True
    return bool(POLITE_IMPERATIVE.search(plain))


final, unchecked, en_wrong, normalised, flags = {}, [], [], [], collections.defaultdict(list)
actions = collections.Counter()
for iid in sorted(items):
    o = opus.get(iid)
    if o is None:
        unchecked.append(iid); continue
    actions[o['action']] += 1
    if o['action'] == 'en_wrong':
        en_wrong.append({'id': iid, 'problem': o['problem']}); continue
    text = o['de'] if o['action'] == 'fix' else (haiku.get(iid) or {}).get('de', '')
    if o['action'] == 'keep' and iid not in haiku:
        unchecked.append(iid); continue
    source = 'opus' if o['action'] == 'fix' else 'haiku'
    fixed = TENSE_NEUTER.sub(lambda m: 'das' + m.group(0)[len(m.group(1)):], text)
    if fixed != text:
        normalised.append(iid); text = fixed
    if str(iid) in MANUAL:
        assert MANUAL[str(iid)]['from'] == text, f'manual edit {iid}: the text changed'
        text, source = MANUAL[str(iid)]['to'], 'manual'
    final[iid] = {'id': iid, 'de': text, 'source': source, 'problem': o['problem']}
    en = items[iid]['en']['text']
    plain = QUOTED.sub("''", text)  # German words only: English quotes may hold 'Sie', 'perfect'.
    if not text.strip() or text != text.strip():
        flags['empty_or_untrimmed'].append(iid)
    if len(text) > 300:
        flags['over_300'].append(iid)
    if text.strip() == en.strip():
        flags['same_as_en'].append(iid)
    missing = [q for q in QUOTE.findall(en) if q not in text and q.lower() not in text.lower()]
    if missing:
        flags['quote_missing'].append(iid)
    if polite(plain):
        flags['polite_address'].append(iid)
    if GENDER.search(plain):
        flags['gender_marks'].append(iid)
    if SWISS.search(plain):
        flags['swiss_or_old_spelling'].append(iid)
    if TENSE_DE.search(plain):
        flags['tense_in_german'].append(iid)
    if SUBSTANTIV.search(plain):
        flags['substantiv'].append(iid)
    if TENSE_GENDER.search(plain):
        flags['tense_name_gender'].append(iid)
    if GERMAN_QUOTES.search(text):
        flags['german_quotes'].append(iid)
    if CYRILLIC.search(text):
        flags['cyrillic'].append(iid)

(T / 'final-de.json').write_text(json.dumps({'items': list(final.values())}, ensure_ascii=False, indent=1) + '\n')
summary = {'format': 'xe19-merge/1', 'items': len(items), 'haiku_returned': len(haiku), 'haiku_holds': haiku_holds,
           'opus_checked': len(opus), 'opus_holds': opus_holds, 'actions': dict(actions), 'final': len(final),
           'source': dict(collections.Counter(f['source'] for f in final.values())), 'unchecked': unchecked, 'en_wrong': en_wrong, 'normalised': normalised,
           'flags': {k: v for k, v in sorted(flags.items())}}
(D / 'merge-summary.json').write_text(json.dumps(summary, ensure_ascii=False, indent=1) + '\n')
print(json.dumps({k: (v if not isinstance(v, (list, dict)) or k in ('actions', 'source') else (len(v) if isinstance(v, list) else {a: len(b) for a, b in v.items()}))
                  for k, v in summary.items()}, ensure_ascii=False, indent=1))
