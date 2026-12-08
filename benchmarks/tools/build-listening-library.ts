/**
 * P7.10: the Listening library (packages/exam-domain/library/ielts-listening.v*.json) from the tests of the content rounds.
 *
 *   npm run bench:listening-library            rebuild the library files
 *   npm run bench:listening-library -- --check fail if a file differs from a fresh build
 *
 * Source: benchmarks/runs/<round>/tests/*.json and report.json (exam:listening:pilot). The audio is not in the library: each
 * part names its file in S3 by content, exam/listening/<sha256>.mp3, with the hash, size and length the recording check
 * measured; exam:listening:upload puts the local files there (after the owner's «да» on the list), exam:import-listening
 * refuses a part whose file is missing. One library serves Academic and General Training (the Listening test is the same).
 * A test is served only when "published"; "review" only with EXAM_LISTENING_DRAFTS. A content change is a new version.
 */
import {readFileSync, writeFileSync} from 'node:fs';
import {join, resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {checkListeningTest, type ListeningPart, type ListeningTest} from '../../packages/exam-domain/src/index.js';

type Status = 'review' | 'published' | 'retired';
// frozen: the content is already published under this version and the round's files have moved on (a --redo): only the
// statuses change, the rest of the file stays as it is.
// soundCheckRun: the round whose sound check the version plays, when its own round made none (the same narrator voice).
type Version = {version: string; run: string; note?: string; frozen?: boolean; soundCheckRun?: string; tests: {key: string; status: Status}[]};

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PREFIX = 'exam/listening/';
const PILOT = 'benchmarks/runs/exam-listening-pilot-1';
const title = (key: string) => `Listening practice test ${key.replace(/^l/, '')}`;
// 2026-11-27: the owner listened to the whole pilot («послушал, всё ок»); Claude reviewed the 80 questions (P7.9 §3–4).
// 2026-11-28: the owner found the spelled names too fast and "Heron" heard as "herring"; Part 1 of both tests was voiced again
// with a pause after each letter and Heron spelled (P7.10 §6), so v1 is retired and v2 carries the same tests.
const VERSIONS: Version[] = [
  {version: 'v1', run: PILOT, frozen: true, note: 'The two pilot tests (P7.9), reviewed in full and listened to by the owner.',
    tests: [{key: 'l1', status: 'retired'}, {key: 'l2', status: 'retired'}]},
  {version: 'v2', run: PILOT, frozen: true, note: 'The pilot tests (P7.9) with Part 1 voiced again: names spelled one letter at a time, Heron spelled (owner, 2026-11-28).',
    tests: [{key: 'l1', status: 'retired'}, {key: 'l2', status: 'retired'}]},
  // 2026-11-28, after round A2: British and Australian parts and the narrator voiced by ElevenLabs, American parts by xAI as before.
  {version: 'v3', run: 'benchmarks/runs/exam-listening-revoice-1',
    note: 'The pilot tests (P7.9, with the v2 edits) voiced with the voices the owner chose: ElevenLabs for British and Australian English and the narrator, xAI for American English.',
    tests: [{key: 'l1', status: 'published'}, {key: 'l2', status: 'published'}]},
  // 2026-11-28, round C (P7.11): 8 new tests with prompts ls-2 and the voices of v3; Claude reviewed the 320 questions, the owner
  // answered the review («можешь собирать v4 и готовить загрузку записей»). The narrator is v3's, so is its sound check.
  {version: 'v4', run: 'benchmarks/runs/exam-listening-set-1', soundCheckRun: 'benchmarks/runs/exam-listening-revoice-1',
    note: 'Eight new tests (P7.11), written with the Part 1 spelling rule and voiced with the voices of v3: ElevenLabs for British, Australian and New Zealand English and the narrator, xAI for American English.',
    tests: ['l3', 'l4', 'l5', 'l6', 'l7', 'l8', 'l9', 'l10'].map(key => ({key, status: 'published' as Status}))},
  {version: 'v5', run: 'benchmarks/runs/exam-listening-set-2', soundCheckRun: 'benchmarks/runs/exam-listening-revoice-1',
    note: 'Two new tests (P7.11 round D) covering short answers, maps and flow charts, with the same voices and sound check as v4.',
    tests: [{key: 'l11', status: 'published'}, {key: 'l12', status: 'published'}]},
  {version: 'v6', run: 'benchmarks/runs/exam-listening-set-3', soundCheckRun: 'benchmarks/runs/exam-listening-revoice-1',
    note: 'Four new tests (P7.11 round E), each with short answers, a map and a flow chart. Reuses the published sound check.',
    tests: ['l13', 'l14', 'l15', 'l16'].map(key => ({key, status: 'published' as Status}))},
  {version: 'v7', run: 'benchmarks/runs/exam-listening-set-4', soundCheckRun: 'benchmarks/runs/exam-listening-revoice-1',
    note: 'Two new tests (P7.11 round F), each with short answers, a map and a flow chart. Reuses the published sound check.',
    tests: [{key: 'l17', status: 'published'}, {key: 'l18', status: 'published'}]},
];

type Audio = {file: string; sha256: string; bytes: number; durationMs: number};
type Report = {id: string; tests: {id: string; file: string}[]; soundCheck?: Audio & {text: string; voice: {provider: string; voice: string}}};
const s3 = (sha256: string) => `${PREFIX}${sha256}.mp3`;

function part(p: ListeningPart & {meta?: {topic: string}}): ListeningPart & {topic: string} {
  const {meta, ...rest} = p;
  if (!rest.audio) throw new Error(`${rest.title}: no audio`);
  return {
    ...rest,
    topic: meta?.topic ?? rest.title,
    // What the voice was given stays in the round's files: the product needs only what was said.
    turns: rest.turns.map(({say: _say, ...t}) => t),
    audio: {...rest.audio, file: s3(rest.audio.sha256)},
  };
}

const check = process.argv.includes('--check');
let stale = false;
function write(out: string, text: string, summary: string) {
  if (check) {
    let current = '';
    try { current = readFileSync(join(root, out), 'utf8'); } catch { /* missing */ }
    if (current !== text) {
      console.error(`${out} is stale: run npm run bench:listening-library`);
      stale = true;
    }
  } else {
    writeFileSync(join(root, out), text);
    console.log(`${out}: ${summary}`);
  }
}

for (const v of VERSIONS) {
  const out = `packages/exam-domain/library/ielts-listening.${v.version}.json`;
  if (v.frozen) {
    const library = JSON.parse(readFileSync(join(root, out), 'utf8')) as {tests: {key: string; status: Status}[]};
    for (const entry of v.tests) {
      const test = library.tests.find(t => t.key === entry.key);
      if (!test) throw new Error(`${entry.key}: not in ${out}`);
      test.status = entry.status;
    }
    write(out, `${JSON.stringify(library, null, 2)}\n`, `frozen; ${library.tests.map(t => `${t.key} ${t.status}`).join(', ')}`);
    continue;
  }
  const report = JSON.parse(readFileSync(join(root, v.run, 'report.json'), 'utf8')) as Report;
  const soundReport = v.soundCheckRun ? JSON.parse(readFileSync(join(root, v.soundCheckRun, 'report.json'), 'utf8')) as Report : report;
  if (!soundReport.soundCheck) throw new Error(`${v.soundCheckRun ?? v.run}: no sound check`);
  const tests = v.tests.map(entry => {
    const source = report.tests.find(t => t.id === entry.key);
    if (!source) throw new Error(`${entry.key}: not in ${v.run}`);
    const test = JSON.parse(readFileSync(join(root, v.run, source.file), 'utf8')) as ListeningTest;
    const parts = test.parts.map(p => part(p as ListeningPart & {meta?: {topic: string}}));
    const problems = checkListeningTest({...test, parts});
    if (problems.length) throw new Error(`${entry.key}: ${problems.join('; ')}`);
    return {key: entry.key, status: entry.status, title: title(entry.key), parts};
  });
  const sound = soundReport.soundCheck;
  const library = {
    libraryKey: 'ielts-listening',
    version: v.version,
    about: 'Original IELTS-style Listening practice tests written for GoNative Exam Prep by AI (not official IELTS material), each question checked by code, by two blind solvers and by a third controller model; recorded with synthetic voices and checked by transcription.',
    ...(v.note ? {note: v.note} : {}),
    examKeys: ['ielts-academic', 'ielts-general-training'],
    sectionKey: 'listening',
    origin: 'generated',
    pipeline: {round: report.id, report: `${v.run}/report.json`},
    soundCheck: {text: sound.text, file: s3(sound.sha256), sha256: sound.sha256, bytes: sound.bytes, durationMs: sound.durationMs},
    tests,
  };
  write(out, `${JSON.stringify(library, null, 2)}\n`, `${tests.map(t => `${t.key} ${t.status}`).join(', ')}; audio ${tests.flatMap(t => t.parts).length + 1} files`);
}
if (check) {
  if (stale) process.exit(1);
  console.log('Listening libraries are current');
}
