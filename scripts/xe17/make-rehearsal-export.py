#!/usr/bin/env python3
"""XE-17: tmp/xe17/export-rehearsal.gen.php = scripts/xe17/export-rehearsal.php with the bundle's entries inlined (no texts).

usage: python3 -I scripts/xe17/make-rehearsal-export.py <MultiAdmin>/resources/data/edu/explanations-xe17.json
"""
import hashlib, json, sys
from pathlib import Path

raw = Path(sys.argv[1]).read_bytes()
bundle = json.loads(raw)
entries = [{k: e[k] for k in ('item_id', 'content_hash', 'topic', 'spec_version', 'en_sha256')} for e in bundle['items']]
data = json.dumps(entries, separators=(',', ':'))
assert 'XE17ENTRIES' not in data and '__' not in data
tpl = Path('scripts/xe17/export-rehearsal.php').read_text()
assert tpl.count('__ENTRIES__') == 1 and tpl.count('__BUNDLE_SHA__') == 1
out = tpl.replace('__BUNDLE_SHA__', hashlib.sha256(raw).hexdigest()).replace('__ENTRIES__', data)
Path('tmp/xe17/export-rehearsal.gen.php').write_text(out)
print(json.dumps({'entries': len(entries), 'bundle_sha256': hashlib.sha256(raw).hexdigest(), 'script_bytes': len(out.encode()),
                  'script_sha256': hashlib.sha256(out.encode()).hexdigest()}))
