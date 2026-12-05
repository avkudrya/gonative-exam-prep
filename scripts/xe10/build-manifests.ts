/**
 * XE-10 (docs/phase-4/P4.19-xe10-explanations.md): the frozen request files of the wave. Sends nothing. XE-8's builder, part B only:
 * the 2 items WG repaired in bank revision v7 on 2026-12-05 (50825, 50953, XE-10 rejects) have no explanation rows and no generator draft.
 *
 *   b-haiku       Haiku first pass (XE-2 / XE-6 / XE-8 B protocol: effort high, max_tokens 32 000, 20 items per request), draft null.
 *   b-opus-base   the Opus second pass before Haiku's results exist (`first: null`). Never submitted: it measures the input; the
 *                 real b-opus file is built from Haiku's results (build-b-opus.ts) and counted again before it is sent.
 *
 * usage: node --import tsx scripts/xe10/build-manifests.ts
 * in:    tmp/xe10/{items,topics}.json (local-items.php for the estimate, export-items.php before sending), scripts/xe10/prompts/*.md
 * out:   tmp/xe10/<step>-requests.jsonl (bank content, not in Git), docs/phase-4/xe10/<step>-manifest.json
 */
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';

const OPUS = 'claude-opus-5-5';
const HAIKU = 'claude-haiku-5-5';
const CHUNK = 20;
// Batches: 50 % of the list price. Opus 5.5 $4 / $20, Haiku 5.5 $0.10 / $0.50 per MTok (prompts up to 100K tokens).
const PRICE = {opus: {input: 2, output: 10}, haiku: {input: 0.05, output: 0.25}};
const CHARS_PER_TOKEN = 3;
const opusCap = (n: number) => Math.min(12000, 1500 + 600 * n);
const HAIKU_MAX = 32000;
// Measured: XE-1.2b ≈ 231 Opus output tokens per item, XE-4 136 (mostly keep); XE-2 Haiku ≈ 700 planned. Planning values only.
const EXPECTED = {bHaiku: 700, bOpus: 260};

type Payload = Record<string, any>;
type Item = {id: number; type: string; cefr: string; topic: string; payload: Payload; provenance: string; part: 'A' | 'B'; gp: boolean;
  explanations?: Record<string, {text: string; provenance: string}>};

const NOTHING = '(nothing: the gap stays empty)';
const read = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const exported = read('tmp/xe10/items.json');
const items: Item[] = exported.items;
const topics = new Map<string, any>(read('tmp/xe10/topics.json').topics.map((t: any) => [t.slug, t]));
/** The exercise as the learner sees it: the task, the choices, the key — never the internal option ids. */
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
const teacher = (i: Item) => (i.explanations?.ru?.provenance === 'imported:mnemonic' ? i.explanations.ru.text : null);

const str = {type: 'string'};
const resultSchema = (required: string[], props: Record<string, any>) => ({
  type: 'object', additionalProperties: false, required: ['results'],
  properties: {results: {type: 'array', items: {type: 'object', additionalProperties: false, required, properties: props}}},
});
const opusProps = (judged: string) => ({id: {type: 'integer'}, key_ok: {type: 'boolean'}, key_reason: str, accepted_missing: {type: 'array', items: str},
  action: {type: 'string', enum: ['keep', 'fix', 'reject']}, teacher_ru_ok: {type: 'string', enum: ['ok', 'wrong', 'none']}, [judged]: {type: 'boolean'},
  problem: str, en: str, ru: str, uk: str});
const SCHEMA = {
  bHaiku: resultSchema(['id', 'key_ok', 'verdict', 'reason', 'ru_original', 'en', 'ru', 'uk'], {id: {type: 'integer'}, key_ok: {type: 'boolean'},
    verdict: {type: 'string', enum: ['ok', 'fixed', 'written', 'reject']}, reason: str, ru_original: {type: 'string', enum: ['ok', 'wrong', 'none']}, en: str, ru: str, uk: str}),
  bOpus: resultSchema(['id', 'key_ok', 'key_reason', 'accepted_missing', 'action', 'teacher_ru_ok', 'first_correct', 'problem', 'en', 'ru', 'uk'], opusProps('first_correct')),
};

type Req = {custom_id: string; topic: string; gp: boolean; items: number[]; types: string[]; max_tokens: number; approx_input_tokens: number};
function build(step: string, prefix: string, part: 'A' | 'B', o: {model: string; effort: string; cap: (n: number) => number; prompt: string; schema: object;
  view: (i: Item) => object; note?: (slug: string) => string; expected: number; price: {input: number; output: number}; submit: boolean}) {
  const prompt = readFileSync(o.prompt, 'utf8');
  const groups = new Map<string, Item[]>();
  for (const i of items.filter(x => x.part === part).sort((a, b) => a.id - b.id)) {
    const k = `${i.topic}\t${i.gp ? 'g' : 'x'}`;
    groups.set(k, [...(groups.get(k) ?? []), i]);
  }
  const lines: string[] = [];
  const requests: Req[] = [];
  for (const [k, group] of [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const [slug, g] = k.split('\t');
    const topic = topics.get(slug);
    if (!topic?.spec) throw new Error(`no specification for ${slug}`);
    const spec = `Topic: ${slug} (CEFR ${topic.cefr.join('-')}), specification version ${topic.spec.version}:\n${JSON.stringify(topic.spec.spec)}`
      + (o.note ? `\n\n${o.note(slug)}` : '');
    for (let n = 0; n < group.length; n += CHUNK) {
      const chunk = group.slice(n, n + CHUNK);
      const custom_id = `${prefix}-${slug}`.slice(0, 56) + `-${g}${String(n / CHUNK + 1).padStart(2, '0')}`;
      const body = `Items (${chunk.length}):\n${JSON.stringify(chunk.map(o.view))}`;
      const params = {model: o.model, max_tokens: o.cap(chunk.length), thinking: {type: 'adaptive'}, output_config: {effort: o.effort, format: {type: 'json_schema', schema: o.schema}},
        system: prompt, messages: [{role: 'user', content: [{type: 'text', text: spec}, {type: 'text', text: body}]}]};
      lines.push(JSON.stringify({custom_id, params}));
      requests.push({custom_id, topic: slug, gp: g === 'g', items: chunk.map(x => x.id), types: [...new Set(chunk.map(x => x.type))].sort(),
        max_tokens: o.cap(chunk.length), approx_input_tokens: Math.ceil((prompt.length + spec.length + body.length + JSON.stringify(o.schema).length) / CHARS_PER_TOKEN)});
    }
  }
  if (new Set(requests.map(r => r.custom_id)).size !== requests.length) throw new Error(`${step}: duplicate custom_id`);
  const jsonl = lines.join('\n') + '\n';
  const file = `tmp/xe10/${step}-requests.jsonl`;
  writeFileSync(file, jsonl);
  const sum = (rs: Req[]) => {
    const n = rs.reduce((s, r) => s + r.items.length, 0);
    const approxIn = rs.reduce((s, r) => s + r.approx_input_tokens, 0);
    const worstOut = rs.reduce((s, r) => s + r.max_tokens, 0);
    return {items: n, requests: rs.length, approx_input_tokens: approxIn, expected_output_tokens: n * o.expected, worst_output_tokens: worstOut};
  };
  const manifest = {
    format: 'xe10-manifest/1', step, model: o.model, batches: true, thinking: 'adaptive', effort: o.effort, chunk: CHUNK, no_pilot: true,
    submit: o.submit ? 'only under docs/phase-4/xe10/<step>-authorization.json' : 'never: input measurement only',
    export: {source: exported.source ?? 'production', exported_at: exported.exported_at, scanned_at: exported.scanned_at},
    prompt_file: o.prompt, prompt_sha256: sha(prompt), requests_sha256: sha(jsonl), requests_file: file,
    scope: {all: sum(requests), grammar_practice: sum(requests.filter(r => r.gp))},
    price_usd_per_mtok: o.price,
    estimate: {note: 'Input approximated at 3 characters per token; count_tokens replaces it.', expected_output_tokens: sum(requests).expected_output_tokens},
    requests,
  };
  writeFileSync(`docs/phase-4/xe10/${step}-manifest.json`, JSON.stringify(manifest, null, 1) + '\n');
  console.log(step, JSON.stringify(manifest.scope), manifest.requests_sha256.slice(0, 8));
}

build('b-haiku', 'xe10h', 'B', {model: HAIKU, effort: 'high', cap: () => HAIKU_MAX, prompt: 'scripts/xe10/prompts/b-haiku-review.md', schema: SCHEMA.bHaiku,
  view: i => ({...task(i), draft: null, ru_original: teacher(i)}),
  expected: EXPECTED.bHaiku, price: PRICE.haiku, submit: true});

build('b-opus-base', 'xe10o', 'B', {model: OPUS, effort: 'medium', cap: opusCap, prompt: 'scripts/xe10/prompts/b-opus-review.md', schema: SCHEMA.bOpus,
  view: i => ({...task(i), teacher_ru: teacher(i), why: ['check'], first: null}),
  expected: EXPECTED.bOpus, price: PRICE.opus, submit: false});
