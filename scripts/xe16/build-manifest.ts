/**
 * XE-16 (docs/phase-4/P4.25-xe16-ordering-explanations.md): Opus 5.5 writes and checks the explanations of the shared grammar items
 * that have none in any language — 400 `ordering` items GP's written-translation batches inserted on 2026-12-14/15 (source_ref
 * gp:written:…). XE-5's one-step protocol (Opus is the only writer and checker: write or reject), five languages at once
 * (en, ru, uk, es, pl). Medium effort, 15 items per request by topic, max_tokens 1 500 + 1 000 per item. No pilot. Sends nothing.
 *
 *   node --import tsx scripts/xe16/build-manifest.ts             → opus (every item)
 *   node --import tsx scripts/xe16/build-manifest.ts rerun       → opus-rerun (the items merge.py lists as unchecked; 1 500 + 1 500 per item)
 * in:    tmp/xe16/export.json (export-ordering.php, SELECT only), scripts/xe16/prompts/opus-write.md
 * out:   tmp/xe16/<step>-requests.jsonl (bank content, not in Git), docs/phase-4/xe16/<step>-manifest.json
 */
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';

const MODEL = 'claude-opus-5-5';
const CHUNK = 15;
const EFFORT = 'medium';
// Batches: 50 % of the list price ($4 / $20 per MTok).
const PRICE = {input: 2, output: 10};
const CHARS_PER_TOKEN = 3;
// XE-5: ≈ 500 output tokens per item for three texts with thinking; five shorter ordering texts: ≈ 700.
const EXPECTED_OUTPUT_PER_ITEM = 700;
const rerun = process.argv[2] === 'rerun';
const step = rerun ? 'opus-rerun' : 'opus';
const perItem = rerun ? 1500 : 1000;
const capOf = (n: number) => 1500 + perItem * n;
if (existsSync(`docs/phase-4/xe16/${step}-submission.json`)) throw new Error(`${step} was sent: its request file is frozen`);

type Item = {id: number; type: string; cefr: string; topic: string; spec_version: number; payload: {tokens: string[]; accepted: string[]}};
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const exportRaw = readFileSync('tmp/xe16/export.json', 'utf8');
const exported = read('tmp/xe16/export.json');
let items: Item[] = exported.items;
if (items.some(i => i.type !== 'ordering')) throw new Error('XE-16 covers ordering items only');
if (rerun) {
  const only = new Set<number>(read('docs/phase-4/xe16/merge-summary.json').unchecked);
  items = items.filter(i => only.has(i.id));
}
const topics = new Map<string, any>(exported.topics.map((t: any) => [t.slug, t]));
const prompt = readFileSync('scripts/xe16/prompts/opus-write.md', 'utf8');

const view = (i: Item) => ({id: i.id, cefr: i.cefr, task: 'Put the words in order.', options: i.payload.tokens, key: i.payload.accepted[0]});
const str = {type: 'string'};
const schema = {
  type: 'object', additionalProperties: false, required: ['results'],
  properties: {results: {type: 'array', items: {
    type: 'object', additionalProperties: false,
    required: ['id', 'key_ok', 'key_reason', 'accepted_missing', 'action', 'problem', 'en', 'ru', 'uk', 'es', 'pl'],
    properties: {id: {type: 'integer'}, key_ok: {type: 'boolean'}, key_reason: str, accepted_missing: {type: 'array', items: str},
      action: {type: 'string', enum: ['write', 'reject']}, problem: str, en: str, ru: str, uk: str, es: str, pl: str},
  }}},
};

const byTopic = new Map<string, Item[]>();
for (const item of [...items].sort((a, b) => a.id - b.id)) byTopic.set(item.topic, [...(byTopic.get(item.topic) ?? []), item]);
const lines: string[] = [];
const requests: {custom_id: string; topic: string; items: number[]; max_tokens: number; approx_input_tokens: number}[] = [];
for (const [slug, group] of [...byTopic.entries()].sort(([a], [b]) => a.localeCompare(b))) {
  const topic = topics.get(slug);
  if (!topic?.spec) throw new Error(`no specification for ${slug}`);
  if (group.some(i => i.spec_version !== topic.spec.version)) throw new Error(`spec version mismatch in ${slug}`);
  const spec = `Topic: ${slug} (CEFR ${topic.cefr.join('-')}), specification version ${topic.spec.version}:\n${JSON.stringify(topic.spec.spec)}`;
  for (let i = 0; i < group.length; i += CHUNK) {
    const chunk = group.slice(i, i + CHUNK);
    const custom_id = `xe16${rerun ? 'r' : 'o'}-${slug}-${String(i / CHUNK + 1).padStart(2, '0')}`.slice(0, 64);
    const body = `Items (${chunk.length}):\n${JSON.stringify(chunk.map(view))}`;
    const params = {model: MODEL, max_tokens: capOf(chunk.length), thinking: {type: 'adaptive'}, output_config: {effort: EFFORT, format: {type: 'json_schema', schema}},
      system: prompt, messages: [{role: 'user', content: [{type: 'text', text: spec}, {type: 'text', text: body}]}]};
    lines.push(JSON.stringify({custom_id, params}));
    requests.push({custom_id, topic: slug, items: chunk.map(x => x.id), max_tokens: capOf(chunk.length),
      approx_input_tokens: Math.ceil((prompt.length + spec.length + body.length + JSON.stringify(schema).length) / CHARS_PER_TOKEN)});
  }
}

const jsonl = lines.join('\n') + '\n';
const requestsFile = `tmp/xe16/${step}-requests.jsonl`;
writeFileSync(requestsFile, jsonl);
const n = requests.reduce((s, r) => s + r.items.length, 0);
const approxIn = requests.reduce((s, r) => s + r.approx_input_tokens, 0);
const worstOut = requests.reduce((s, r) => s + r.max_tokens, 0);
const usd = (tokens: number, p: number) => tokens / 1e6 * p;
const manifest = {
  format: 'xe16-manifest/1', step: `XE-16 ${step} (Opus writes and checks en/ru/uk/es/pl)`, model: MODEL, batches: true, thinking: 'adaptive', effort: EFFORT,
  max_tokens: `1500 + ${perItem} per item`, chunk: CHUNK, no_pilot: true,
  export: {exported_at: exported.exported_at, file_sha256: sha(exportRaw)},
  prompt_file: 'scripts/xe16/prompts/opus-write.md', prompt_sha256: sha(prompt), requests_sha256: sha(jsonl), requests_file: requestsFile,
  scope: {items: n, requests: requests.length, topics: byTopic.size},
  price_usd_per_mtok: PRICE,
  estimate: {note: 'Input approximated at 3 characters per token; replaced by count_tokens before the owner is asked.', approx_input_tokens: approxIn,
    expected_output_per_item: EXPECTED_OUTPUT_PER_ITEM, expected_output_tokens: n * EXPECTED_OUTPUT_PER_ITEM, worst_output_tokens: worstOut,
    expected_usd: +(usd(approxIn, PRICE.input) + usd(n * EXPECTED_OUTPUT_PER_ITEM, PRICE.output)).toFixed(4),
    worst_usd: +(usd(approxIn, PRICE.input) + usd(worstOut, PRICE.output)).toFixed(4)},
  requests,
};
writeFileSync(`docs/phase-4/xe16/${step}-manifest.json`, JSON.stringify(manifest, null, 1) + '\n');
console.log(JSON.stringify({...manifest, requests: requests.length}, null, 1));
