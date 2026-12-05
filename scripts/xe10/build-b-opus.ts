/**
 * XE-10 (docs/phase-4/P4.19-xe10-explanations.md; XE-8's part-B builder): the Opus second pass, built from the counted base (b-opus-base: the same
 * requests, items, grouping and settings with `first: null`) and Haiku's checked results (tmp/xe10/b-haiku-checked.json, written by
 * scripts/xe2/check-results.py). Each item gets XE-2's `why` and Haiku's result as `first`. Sends nothing; the request file is counted
 * again (run-batch.ts count b-opus) and sent only under the round's limit.
 *
 *   (no argument)  b-opus  — every part-B item
 *   rest           b-opus2 — the items b-opus returned nothing for (b-opus-checked.json), 10 per request, as XE-2's opus2
 *
 * usage: node --import tsx scripts/xe10/build-b-opus.ts [rest]
 */
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';

const REST = process.argv[2] === 'rest';
const step = REST ? 'b-opus2' : 'b-opus';
const EXPECTED_OUTPUT_PER_ITEM = 260;
const opusCap = (n: number) => Math.min(12000, 1500 + 600 * n);
// XE-2: the checks after which Opus must rewrite rather than only confirm.
const FIX_FLAGS = new Set(['en_key_not_named', 'ru_empty', 'ru_too_long', 'uk_too_long', 'en_too_long', 'en_empty', 'uk_empty',
  'written_despite_draft', 'uk_looks_russian', 'en_has_cyrillic', 'ru_not_cyrillic', 'key_not_ok_but_explained', 'reject_with_text', 'ok_without_draft']);

const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const base = read('docs/phase-4/xe10/b-opus-base-manifest.json');
const baseRaw = readFileSync(base.requests_file, 'utf8');
if (sha(baseRaw) !== base.requests_sha256) throw new Error('b-opus-base request file does not match its manifest');
const checked = new Map<number, any>(read('tmp/xe10/b-haiku-checked.json').items.map((r: any) => [r.id, r]));

function why(id: number): string[] {
  const c = checked.get(id);
  if (!c) return ['missing'];
  const out: string[] = [];
  if (c.verdict === 'reject') out.push('reject');
  if (c.ru_original === 'wrong' || c.flags.includes('teacher_ru_not_judged')) out.push('teacher');
  if (c.flags.some((f: string) => FIX_FLAGS.has(f))) out.push('rewrite');
  return out.length ? out : ['check'];
}
const first = (id: number) => {
  const c = checked.get(id);
  return c ? {key_ok: c.key_ok, verdict: c.verdict, reason: c.reason, teacher_ru: c.ru_original, en: c.en, ru: c.ru, uk: c.uk} : null;
};

const rest = REST ? new Set<number>(read('tmp/xe10/b-opus-checked.json').items.map((r: any) => r.id)) : null;
const lines: string[] = [];
const requests: any[] = [];
for (const line of baseRaw.trim().split('\n')) {
  const r = JSON.parse(line);
  const [spec, body] = r.params.messages[0].content;
  const views = JSON.parse(body.text.split('\n').slice(1).join('\n'))
    .filter((v: any) => !rest || !rest.has(v.id))
    .map((v: any) => ({...v, why: why(v.id), first: first(v.id)}));
  const chunk = REST ? 10 : 20;
  for (let n = 0; n < views.length; n += chunk) {
    const part = views.slice(n, n + chunk);
    const custom_id = REST ? `${r.custom_id.replace(/^xe10o/, 'xe10p')}-${n / chunk + 1}` : r.custom_id;
    const params = {...r.params, max_tokens: opusCap(part.length),
      messages: [{role: 'user', content: [spec, {type: 'text', text: `Items (${part.length}):\n${JSON.stringify(part)}`}]}]};
    lines.push(JSON.stringify({custom_id, params}));
    const tally: Record<string, number> = {};
    for (const v of part) for (const w of v.why) tally[w] = (tally[w] ?? 0) + 1;
    const meta = base.requests.find((q: any) => q.custom_id === r.custom_id);
    requests.push({custom_id, topic: meta.topic, gp: meta.gp, items: part.map((v: any) => v.id), types: [...new Set(part.map((v: any) => v.type))].sort(),
      why: tally, max_tokens: opusCap(part.length)});
  }
}
if (!REST && requests.length !== base.requests.length) throw new Error('request count differs from the base');
const jsonl = lines.join('\n') + '\n';
const file = `tmp/xe10/${step}-requests.jsonl`;
writeFileSync(file, jsonl);
const n = requests.reduce((s, r) => s + r.items.length, 0);
const whyAll: Record<string, number> = {};
for (const r of requests) for (const [k, v] of Object.entries(r.why as Record<string, number>)) whyAll[k] = (whyAll[k] ?? 0) + v;
const manifest = {
  format: 'xe10-manifest/1', step, model: base.model, batches: true, thinking: 'adaptive', effort: base.effort, chunk: REST ? 10 : 20, no_pilot: true,
  submit: `only under docs/phase-4/xe10/${step}-authorization.json`, base_requests_sha256: base.requests_sha256,
  haiku_checked_sha256: sha(readFileSync('tmp/xe10/b-haiku-checked.json', 'utf8')),
  prompt_file: base.prompt_file, prompt_sha256: base.prompt_sha256, requests_sha256: sha(jsonl), requests_file: file,
  scope: {items: n, requests: requests.length, why: whyAll, grammar_practice_items: requests.filter(r => r.gp).reduce((s, r) => s + r.items.length, 0)},
  price_usd_per_mtok: base.price_usd_per_mtok,
  estimate: {expected_output_tokens: n * EXPECTED_OUTPUT_PER_ITEM, worst_output_tokens: requests.reduce((s, r) => s + r.max_tokens, 0)},
  requests,
};
writeFileSync(`docs/phase-4/xe10/${step}-manifest.json`, JSON.stringify(manifest, null, 1) + '\n');
console.log(JSON.stringify({...manifest, requests: requests.length}, null, 1));
