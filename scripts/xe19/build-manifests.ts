/**
 * XE-19 (docs/phase-4/P4.28-xe19-explanations-de.md): the frozen request files of the German wave. Sends nothing.
 * XE-17's builder (scripts/xe17/build-manifests.ts) for German, all seven grammar item types in one wave (XE-11 + XE-13 scope).
 *
 *   de-haiku      Haiku writes the German text from the checked English one (effort medium, 40 items per request, one topic per request).
 *   de-opus-base  the Opus check before Haiku's results exist: `first.de` is the English text as a same-length stand-in. Never submitted:
 *                 it measures the input; the real de-opus files are built from Haiku's results and counted again before they are sent.
 *
 * Scope: every shared grammar item with a current English explanation and no German row (locales.de = 'none' in tmp/xe19/export.json,
 * scripts/xe19/export-de.php): the items Grammar Practice serves (multiple_choice, gap_choice, gap_fill, ordering) and the ones only
 * Worksheets serves (error_correction, transformation, word_forms). No topic specification: the English text was checked against the
 * item and its specification in XE-1..XE-14 and the bank revisions; this wave only carries it into German.
 *
 *   de-opus-pilot  the Opus check on the requests spread over the topic list (every 43rd request), with `first` = Haiku's result:
 *                  measures the real output per item before the rest is sized.
 *   de-opus[-a|-b] the Opus check on all other requests; max_tokens = 1200 + <per-item> per item, the per-item value taken from the
 *                  pilot; split into two halves (alternate requests) when the worst case of the rest does not fit the round limit.
 *
 * usage: node --import tsx scripts/xe19/build-manifests.ts                     (de-haiku + de-opus-base; refused once de-haiku was sent)
 *        node --import tsx scripts/xe19/build-manifests.ts opus-pilot
 *        node --import tsx scripts/xe19/build-manifests.ts opus-rest <per-item> [split]
 *        node --import tsx scripts/xe19/build-manifests.ts opus-rerun     (the items Opus left out: merge-summary.json `unchecked`)
 * in:    tmp/xe19/export.json (export-de.php), scripts/xe19/prompts/*.md, tmp/xe19/de-haiku-results.jsonl (Opus steps)
 * out:   tmp/xe19/<step>-requests.jsonl (bank content, not in Git), docs/phase-4/xe19/<step>-manifest.json
 */
import {createHash} from 'node:crypto';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';

const OPUS = 'claude-opus-5-5';
const HAIKU = 'claude-haiku-5-5';
const CHUNK = 40;
// Batches: 50 % of the list price. Opus 5.5 $4 / $20, Haiku 5.5 $0.10 / $0.50 per MTok (prompts up to 100K tokens).
const PRICE = {opus: {input: 2, output: 10}, haiku: {input: 0.05, output: 0.25}};
const CHARS_PER_TOKEN = 3;
const opusCap = (n: number) => 1200 + 250 * n;
const HAIKU_MAX = 32000;
// Planning values (output tokens per item, thinking included), from the Spanish waves' actual usage (XE-11: Haiku 161, Opus 41 per
// item; docs/phase-4/xe11/es-*-costs.json), kept from XE-15 (Polish actual: Haiku 191, Opus ≤ 86 in the pilot; XE-17 Portuguese: Opus ≤ 52 in the pilot).
const EXPECTED = {haiku: 240, opus: 70};

type Payload = Record<string, any>;
type Item = {id: number; type: string; cefr: string; topic: string; gp: boolean; payload: Payload; en: {text: string}};
const NOTHING = '(nothing: the gap stays empty)';
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const exported = read('tmp/xe19/export.json');
const items: Item[] = exported.items.filter((i: Item & {locales: Record<string, string>}) => i.locales.de === 'none');

/** The exercise as the learner sees it (scripts/xe10/build-manifests.ts task(): the four Grammar Practice types and the three others). */
function task(item: Item) {
  const p = item.payload;
  const base = {id: item.id, type: item.type, cefr: item.cefr};
  switch (item.type) {
    case 'multiple_choice': {
      const texts = new Map<string, string>(p.options.map((o: any) => [o.id, o.text]));
      return {...base, task: p.stem ?? 'Choose the correct option.', options: p.options.map((o: any) => o.text), multi_select: Boolean(p.multi_select),
        key: p.correct.map((c: string) => texts.get(c))};
    }
    case 'gap_choice':
      return {...base, task: p.text, options: p.gaps.map((g: any) => ({gap: g.id, options: g.options})), key: p.gaps.map((g: any) => ({gap: g.id, answer: g.correct}))};
    case 'gap_fill':
      return {...base, task: p.text, key: p.gaps.map((g: any) => (g.accepted.length
        ? {gap: g.id, answer: g.accepted[0], accepted: g.accepted.slice(1), ...(g.allow_empty ? {empty_ok: true} : {})}
        : {gap: g.id, answer: NOTHING, accepted: []}))};
    case 'ordering':
      return {...base, task: 'Put the words in order.', options: p.tokens, key: p.accepted[0], accepted: p.accepted.slice(1)};
    case 'error_correction': {
      if (p.errors.length !== 1) throw new Error(`error_correction ${item.id}: ${p.errors.length} errors`);
      const [e] = p.errors;
      return {...base, task: p.text, mistake: p.text.slice(e.span[0], e.span[1]), key: e.corrections[0], accepted: e.corrections.slice(1)};
    }
    case 'transformation':
      return {...base, task: p.source, instruction: String(p.task).replace(/_/g, ' '), constraint: p.constraint, key: p.accepted[0], accepted: p.accepted.slice(1)};
    case 'word_forms':
      return {...base, task: `Give the forms of '${p.base}': ${p.fields.map((f: any) => f.key.replace(/_/g, ' ')).join(', ')}.`, base: p.base,
        key: p.fields.map((f: any) => ({form: f.key.replace(/_/g, ' '), answer: f.accepted[0], accepted: f.accepted.slice(1)}))};
    default:
      throw new Error(`unexpected type ${item.type}`);
  }
}

const str = {type: 'string'};
const resultSchema = (required: string[], props: Record<string, any>) => ({
  type: 'object', additionalProperties: false, required: ['results'],
  properties: {results: {type: 'array', items: {type: 'object', additionalProperties: false, required, properties: props}}},
});
const SCHEMA = {
  haiku: resultSchema(['id', 'en_ok', 'de', 'note'], {id: {type: 'integer'}, en_ok: {type: 'boolean'}, de: str, note: str}),
  opus: resultSchema(['id', 'action', 'de', 'problem'], {id: {type: 'integer'}, action: {type: 'string', enum: ['keep', 'fix', 'en_wrong']}, de: str, problem: str}),
};

type Req = {custom_id: string; topic: string; items: number[]; max_tokens: number; approx_input_tokens: number};
function build(step: string, prefix: string, o: {model: string; effort: string; cap: (n: number) => number; prompt: string; schema: object;
  view: (i: Item) => object; expected: number; price: {input: number; output: number}; submit: boolean;
  select?: (index: number) => boolean; only?: Set<number>; extra?: Record<string, unknown>}) {
  const prompt = readFileSync(o.prompt, 'utf8');
  const groups = new Map<string, Item[]>();
  for (const i of [...items].sort((a, b) => a.id - b.id)) {
    if (!o.only || o.only.has(i.id)) groups.set(i.topic, [...(groups.get(i.topic) ?? []), i]);
  }
  const lines: string[] = [];
  const requests: Req[] = [];
  let index = -1;
  for (const [slug, group] of [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    for (let n = 0; n < group.length; n += CHUNK) {
      index++;
      if (o.select && !o.select(index)) continue;
      const chunk = group.slice(n, n + CHUNK);
      const custom_id = `${prefix}-${slug}`.slice(0, 56) + `-${String(n / CHUNK + 1).padStart(3, '0')}`;
      const body = `Topic: ${slug}\n\nItems (${chunk.length}):\n${JSON.stringify(chunk.map(o.view))}`;
      const params = {model: o.model, max_tokens: o.cap(chunk.length), thinking: {type: 'adaptive'},
        output_config: {effort: o.effort, format: {type: 'json_schema', schema: o.schema}},
        system: prompt, messages: [{role: 'user', content: [{type: 'text', text: body}]}]};
      lines.push(JSON.stringify({custom_id, params}));
      requests.push({custom_id, topic: slug, items: chunk.map(x => x.id), max_tokens: o.cap(chunk.length),
        approx_input_tokens: Math.ceil((prompt.length + body.length + JSON.stringify(o.schema).length) / CHARS_PER_TOKEN)});
    }
  }
  if (new Set(requests.map(r => r.custom_id)).size !== requests.length) throw new Error(`${step}: duplicate custom_id`);
  const jsonl = lines.join('\n') + '\n';
  const file = `tmp/xe19/${step}-requests.jsonl`;
  writeFileSync(file, jsonl);
  const n = requests.reduce((s, r) => s + r.items.length, 0);
  const manifest = {
    format: 'xe19-manifest/1', step, model: o.model, ...(o.extra ?? {}), batches: true, thinking: 'adaptive', effort: o.effort, chunk: CHUNK, no_pilot: true,
    submit: o.submit ? 'only under docs/phase-4/xe19/<step>-authorization.json' : 'never: input measurement only',
    export: {source: exported.source, exported_at: exported.summary.scanned_at, file_sha256: sha(readFileSync('tmp/xe19/export.json', 'utf8'))},
    prompt_file: o.prompt, prompt_sha256: sha(prompt), requests_sha256: sha(jsonl), requests_file: file,
    scope: {items: n, requests: requests.length, approx_input_tokens: requests.reduce((s, r) => s + r.approx_input_tokens, 0),
      worst_output_tokens: requests.reduce((s, r) => s + r.max_tokens, 0)},
    price_usd_per_mtok: o.price,
    estimate: {note: 'Output tokens per item are planning values; count_tokens gives the exact input.', expected_output_per_item: o.expected,
      expected_output_tokens: n * o.expected},
    requests,
  };
  writeFileSync(`docs/phase-4/xe19/${step}-manifest.json`, JSON.stringify(manifest, null, 1) + '\n');
  console.log(step, JSON.stringify(manifest.scope), manifest.requests_sha256.slice(0, 8));
}

const [mode, perItemArg, splitArg] = process.argv.slice(2);
const opusOptions = {model: OPUS, effort: 'medium', prompt: 'scripts/xe19/prompts/de-opus.md', schema: SCHEMA.opus, expected: EXPECTED.opus,
  price: PRICE.opus};

/** Haiku's result per item (null when its request failed, was cut off or left the item out). */
function haikuResults() {
  const file = 'tmp/xe19/de-haiku-results.jsonl';
  const fence = read('docs/phase-4/xe19/de-haiku-submission.json');
  if (fence.status !== 'ended_reconciled') throw new Error('de-haiku is not reconciled');
  const out = new Map<number, {en_ok: boolean; de: string; note: string}>();
  for (const line of readFileSync(file, 'utf8').trim().split('\n')) {
    const r = JSON.parse(line);
    if (r.result.type !== 'succeeded' || r.result.message.stop_reason !== 'end_turn') continue;
    const text = r.result.message.content.filter((c: any) => c.type === 'text').map((c: any) => c.text).join('');
    let rows: any[];
    try { rows = JSON.parse(text).results; } catch { continue; }
    for (const row of rows) if (Number.isInteger(row.id)) out.set(row.id, {en_ok: row.en_ok, de: row.de, note: row.note});
  }
  return out;
}
const PILOT_EVERY = 43;
const isPilot = (index: number) => index % PILOT_EVERY === 21;

if (mode === undefined) {
  if (existsSync('docs/phase-4/xe19/de-haiku-submission.json')) throw new Error('de-haiku was sent: its request file is frozen');
  build('de-haiku', 'xe19h', {model: HAIKU, effort: 'medium', cap: () => HAIKU_MAX, prompt: 'scripts/xe19/prompts/de-haiku.md', schema: SCHEMA.haiku,
    view: i => ({...task(i), en: i.en.text}), expected: EXPECTED.haiku, price: PRICE.haiku, submit: true});
  build('de-opus-base', 'xe19o', {...opusOptions, cap: opusCap,
    view: i => ({...task(i), en: i.en.text, first: {en_ok: true, de: i.en.text, note: ''}}), submit: false});
} else if (mode === 'opus-pilot' || mode === 'opus-rest' || mode === 'opus-rerun') {
  const first = haikuResults();
  const view = (i: Item) => ({...task(i), en: i.en.text, first: first.get(i.id) ?? null});
  const extra = {haiku_results_sha256: sha(readFileSync('tmp/xe19/de-haiku-results.jsonl', 'utf8')), haiku_items_returned: first.size};
  if (mode === 'opus-rerun') {
    if (existsSync('docs/phase-4/xe19/de-opus-rerun-submission.json')) throw new Error('de-opus-rerun was sent: its request file is frozen');
    const only = new Set<number>(read('docs/phase-4/xe19/merge-summary.json').unchecked);
    build('de-opus-rerun', 'xe19r', {...opusOptions, cap: opusCap, view, submit: true, only, extra: {...extra, rerun_of: 'de-opus-pilot, de-opus: items not returned'}});
  } else if (mode === 'opus-pilot') {
    if (existsSync('docs/phase-4/xe19/de-opus-pilot-submission.json')) throw new Error('de-opus-pilot was sent: its request file is frozen');
    build('de-opus-pilot', 'xe19p', {...opusOptions, cap: opusCap, view, submit: true, select: isPilot,
      extra: {...extra, pilot: `every ${PILOT_EVERY}th request (index % ${PILOT_EVERY} = 21)`}});
  } else {
    const perItem = Number(perItemArg);
    if (!Number.isInteger(perItem) || perItem < 100 || perItem > 400) throw new Error('per-item max_tokens 100..400 required');
    const cap = (n: number) => 1200 + perItem * n;
    const rest = (index: number) => !isPilot(index);
    const parts: [string, string, (index: number) => boolean][] = splitArg === 'split'
      ? [['de-opus-a', 'xe19a', (k) => rest(k) && k % 2 === 0], ['de-opus-b', 'xe19b', (k) => rest(k) && k % 2 === 1]]
      : [['de-opus', 'xe19o', rest]];
    for (const [step, prefix, select] of parts) {
      if (existsSync(`docs/phase-4/xe19/${step}-submission.json`)) throw new Error(`${step} was sent: its request file is frozen`);
      build(step, prefix, {...opusOptions, cap, view, submit: true, select, extra: {...extra, per_item_max_tokens: perItem, rest_of: 'de-opus-pilot'}});
    }
  }
} else {
  throw new Error('usage: build-manifests.ts [opus-pilot | opus-rest <per-item> [split]]');
}
