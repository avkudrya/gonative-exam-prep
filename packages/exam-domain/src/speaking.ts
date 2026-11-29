/*
 * IELTS Speaking, stage 1: practice without a band (Phase 7, docs/phase-7/P7.12-speaking-design.md). The format of a test
 * (three parts), the content schema, the form checks run by code before any voice is paid for, the rules of an attempt
 * (repeat, show the text, record again), the learner's recording setting, and the fluency figures. No score (ADR-003).
 *
 * Speaking is the same in IELTS Academic and General Training (P6.1 §1), so there is one library. Facts are those of P6.1 §5;
 * values marked "ours" are product choices, not exam rules (the number of questions in Parts 1 and 3 is not official).
 * MultiAdmin's SpeakingForm is the PHP twin of checkSpeakingTest and checkSpeakingLibrary (shared fixture).
 */
import type {Accent} from './listening.js';

export type SpeakingPartNumber = 1 | 2 | 3;

export const SPEAKING_FORMAT = {
  parts: 3,
  /** P6.1 §5: minutes of each part (Part 2 includes the minute of preparation). */
  minutes: [{min: 4, max: 5}, {min: 3, max: 4}, {min: 4, max: 5}],
  /** Ours (P7.12 §6): three topics of four questions in Part 1; the first is about the learner. */
  part1: {topics: 3, questionsPerTopic: 4},
  /** P6.1 §5: a card with a topic and points to cover; ours: 3-4 points, the last one "and explain …", 1-2 questions after. */
  part2: {points: {min: 3, max: 4}, followUps: {min: 1, max: 2}, prepareMs: 60_000, speakMs: 120_000},
  /** Ours (P7.12 §6): 6-8 discussion questions linked to the card, from simple to abstract. */
  part3: {questions: {min: 6, max: 8}},
  /** Ours (P7.12 §3): one answer of Part 1 or 3 is cut at a minute; a pause of 3 s after speech ends it (pilot to tune). */
  answerMs: 60_000,
  silenceEndMs: 3_000,
  /** Ours: a question said by the examiner, in words. */
  questionWords: {min: 4, max: 25},
  /** Ours: a line that opens a topic or Part 3. */
  lineWords: {min: 3, max: 30},
} as const;

/** The examiner of the Listening narrator is not used, so that the voices are not confused (owner, P7.12 §13). */
export const LISTENING_NARRATOR_VOICE = 'UEKYgullGqaF0keqT8Bu';

/** A question as the examiner says it; `audio` once voiced (sha256-named file, as Listening). */
export type SpeakingQuestion = {id: string; text: string; audio?: {file: string; sha256: string; bytes: number; durationMs: number}};

/** Said by the examiner and not answered: a link between topics and parts (owner, P7.12 §22); voiced like a question. */
export type SpeakingLine = SpeakingQuestion;

/** A Part 1 topic: the examiner's line that opens it ("Let's talk about …"), then its questions. */
export type SpeakingTopic = {topic: string; intro: SpeakingLine; questions: SpeakingQuestion[]};

/**
 * The examiner's fixed lines, the same in every test and said in each test's voice (owner, P7.12 §22). Our own words: the
 * official examiner's script is not copied (AGENTS.md rule 6).
 */
export const SPEAKING_FRAMES = {
  opening: {id: 'open', text: 'Hello, and welcome to your speaking practice. In the first part, I will ask you some questions about yourself and about everyday topics.'},
  cardIntro: {id: 'card-intro', text: "Now let's move on to the second part. I'm going to show you a card with a topic. You have one minute to get ready, and you can make notes if you like. Then please talk about the topic for up to two minutes."},
  cardStart: {id: 'card-start', text: 'Your minute is over. Please start talking now.'},
  cardStop: {id: 'card-stop', text: 'Thank you very much.'},
  closing: {id: 'close', text: 'Thank you. That is the end of the practice test.'},
} as const;

export type SpeakingFrameKey = keyof typeof SPEAKING_FRAMES;

export type SpeakingCard = {
  /** "Describe a trip you remember well." */
  topic: string;
  /** "You should say:" points; the last one starts with "and explain". */
  points: string[];
  followUps: SpeakingQuestion[];
};

export type SpeakingExaminer = {provider: 'elevenlabs' | 'xai'; voice: string; accent: Accent; gender: 'female' | 'male'};

export type SpeakingTest = {
  key: string;
  status: 'draft' | 'published';
  title: string;
  /** One examiner for the three parts of a test; accents rotate between tests (owner, P7.12 §13). */
  examiner: SpeakingExaminer;
  /** The fixed lines (SPEAKING_FRAMES) as voiced in this test. */
  frames: Record<SpeakingFrameKey, SpeakingLine>;
  part1: SpeakingTopic[];
  part2: SpeakingCard;
  /** Part 3: its opening line, and the prepared questions of mode A; mode B uses them as its theme and fallback (P7.12 §4). */
  part3: {theme: string; intro: SpeakingLine; questions: SpeakingQuestion[]};
};

/** Rules of an attempt (owner, P7.12 §13). */
export type SpeakingMode = 'test' | 'part';
export type Part3Mode = 'prepared' | 'adaptive';

export const SPEAKING_RULES = {
  /** «Повторить вопрос»: one repeat a question, in both modes. */
  repeatsPerQuestion: 1,
  /** «Показать текст» and recording an answer again: only in the practice of one part. */
  showText: {test: false, part: true},
  rerecord: {test: false, part: true},
  /** Ours (P7.12 §4): mode B waits this long for its question, then takes the next prepared one. */
  adaptiveTimeoutMs: 12_000,
} as const;

export function canShowText(mode: SpeakingMode): boolean {
  return SPEAKING_RULES.showText[mode];
}

export function canRerecord(mode: SpeakingMode): boolean {
  return SPEAKING_RULES.rerecord[mode];
}

/**
 * The learner's recording setting (owner, P7.12 §13 question 5): by default the sound is deleted as soon as the feedback is
 * ready, or within 24 hours if it failed; or kept 7 days to listen again. Transcripts and feedback stay either way.
 */
export type RecordingRetention = 'delete_after_feedback' | 'keep_7_days';

export const RECORDING_RETENTION = {
  default: 'delete_after_feedback' as RecordingRetention,
  options: ['delete_after_feedback', 'keep_7_days'] as RecordingRetention[],
  failedHours: 24,
  keepDays: 7,
} as const;

/**
 * The browser's recording format (P7.12 §3): Opus in WebM (Chrome, Firefox, Android) or AAC in MP4 (Safari, iOS). Given the
 * browser's MediaRecorder.isTypeSupported, the first supported type; null when the browser records neither.
 */
export const RECORDING_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4'] as const;

export function pickRecordingType(isTypeSupported: (type: string) => boolean): (typeof RECORDING_TYPES)[number] | null {
  return RECORDING_TYPES.find(t => isTypeSupported(t)) ?? null;
}

/** The container of a recorded MIME type, as the server accepts it. */
export function recordingContainer(type: string): 'webm' | 'mp4' | null {
  const base = type.split(';')[0].trim().toLowerCase();
  return base === 'audio/webm' ? 'webm' : base === 'audio/mp4' || base === 'audio/x-m4a' ? 'mp4' : null;
}

/** Ours (P7.12 §5): a pause inside an answer that counts as long. */
export const LONG_PAUSE_MS = 2_000;

export type Fluency = {words: number; speakingMs: number; wordsPerMinute: number | null; longPauses: number};

/** Fluency figures of an answer or a part: words a minute of speaking time and pauses longer than LONG_PAUSE_MS. */
export function fluency(words: number, speakingMs: number, pausesMs: number[]): Fluency {
  return {
    words,
    speakingMs,
    wordsPerMinute: speakingMs >= 5_000 ? Math.round(words / (speakingMs / 60_000)) : null,
    longPauses: pausesMs.filter(p => p > LONG_PAUSE_MS).length,
  };
}

/** Every question of a test in the order the examiner asks them, with its part. */
export function speakingQuestions(test: SpeakingTest): {part: SpeakingPartNumber; question: SpeakingQuestion}[] {
  return [
    ...test.part1.flatMap(t => t.questions.map(question => ({part: 1 as const, question}))),
    ...test.part2.followUps.map(question => ({part: 2 as const, question})),
    ...test.part3.questions.map(question => ({part: 3 as const, question})),
  ];
}

/** Everything the examiner says, in order: each line and question once (what is voiced, one file each). */
export function speakingSaid(test: SpeakingTest): {part: SpeakingPartNumber; kind: 'line' | 'question'; said: SpeakingLine}[] {
  const line = (part: SpeakingPartNumber, said: SpeakingLine) => ({part, kind: 'line' as const, said});
  const question = (part: SpeakingPartNumber, said: SpeakingQuestion) => ({part, kind: 'question' as const, said});
  return [
    line(1, test.frames.opening),
    ...test.part1.flatMap(t => [line(1, t.intro), ...t.questions.map(q => question(1, q))]),
    line(2, test.frames.cardIntro), line(2, test.frames.cardStart), line(2, test.frames.cardStop),
    ...test.part2.followUps.map(q => question(2, q)),
    line(3, test.part3.intro),
    ...test.part3.questions.map(q => question(3, q)),
    line(3, test.frames.closing),
  ];
}

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** A capitalised word inside a sentence that is not "I": a name (P7.12 §6: no names, no figures in the questions). */
function names(text: string): string[] {
  return text.split(/(?<=[.?!])\s+/).flatMap(sentence => sentence.split(/\s+/).slice(1))
    .map(w => w.replace(/[^\p{L}'-]/gu, ''))
    .filter(w => /^\p{Lu}/u.test(w) && !/^I('|$)/.test(w));
}

function questionProblems(where: string, q: SpeakingQuestion, ids: Set<string>): string[] {
  const out: string[] = [];
  if (!/^[a-z0-9-]{1,24}$/.test(q.id)) out.push(`${where}: id "${q.id}" is not 1-24 lower-case letters, digits or hyphens`);
  if (ids.has(q.id)) out.push(`${where}: id "${q.id}" used twice`);
  ids.add(q.id);
  const n = words(q.text);
  if (n < SPEAKING_FORMAT.questionWords.min || n > SPEAKING_FORMAT.questionWords.max) {
    out.push(`${where}: ${n} words, not ${SPEAKING_FORMAT.questionWords.min}-${SPEAKING_FORMAT.questionWords.max}`);
  }
  if (!q.text.trim().endsWith('?')) out.push(`${where}: a question ends with "?"`);
  if (/\d/.test(q.text)) out.push(`${where}: figures are said in words`);
  const found = names(q.text);
  if (found.length) out.push(`${where}: a name (${found.join(', ')})`);
  return out;
}

function lineProblems(where: string, l: SpeakingLine | undefined, ids: Set<string>): string[] {
  if (!l || typeof l.text !== 'string') return [`${where}: missing`];
  const out: string[] = [];
  if (!/^[a-z0-9-]{1,24}$/.test(l.id)) out.push(`${where}: id "${l.id}" is not 1-24 lower-case letters, digits or hyphens`);
  if (ids.has(l.id)) out.push(`${where}: id "${l.id}" used twice`);
  ids.add(l.id);
  const n = words(l.text);
  if (n < SPEAKING_FORMAT.lineWords.min || n > SPEAKING_FORMAT.lineWords.max) out.push(`${where}: ${n} words, not ${SPEAKING_FORMAT.lineWords.min}-${SPEAKING_FORMAT.lineWords.max}`);
  if (!l.text.trim().endsWith('.')) out.push(`${where}: a line ends with "." (it asks nothing)`);
  if (/\d/.test(l.text)) out.push(`${where}: figures are said in words`);
  const found = names(l.text);
  if (found.length) out.push(`${where}: a name (${found.join(', ')})`);
  return out;
}

/** Form checks of one test (P7.12 §6): numbers of topics, questions and points, their length and shape. */
export function checkSpeakingTest(test: SpeakingTest): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  if (!/^s\d{1,3}$/.test(test.key)) out.push(`key "${test.key}" is not s<number>`);
  if (test.examiner.voice === LISTENING_NARRATOR_VOICE) out.push('the examiner is the Listening narrator');
  const f = SPEAKING_FORMAT;
  for (const [key, frame] of Object.entries(SPEAKING_FRAMES) as [SpeakingFrameKey, {id: string; text: string}][]) {
    const mine = test.frames?.[key];
    if (!mine || mine.id !== frame.id || mine.text !== frame.text) out.push(`the examiner's line "${key}" is not the fixed one`);
    else ids.add(mine.id);
  }
  if (test.part1.length !== f.part1.topics) out.push(`Part 1: ${test.part1.length} topics, not ${f.part1.topics}`);
  test.part1.forEach((t, i) => {
    if (!t.topic.trim()) out.push(`Part 1 topic ${i + 1}: no name`);
    out.push(...lineProblems(`Part 1 topic ${i + 1} intro`, t.intro, ids));
    if (t.questions.length !== f.part1.questionsPerTopic) out.push(`Part 1 topic ${i + 1}: ${t.questions.length} questions, not ${f.part1.questionsPerTopic}`);
    t.questions.forEach((q, k) => out.push(...questionProblems(`Part 1 topic ${i + 1} question ${k + 1}`, q, ids)));
  });
  const card = test.part2;
  if (!/^Describe\b/.test(card.topic) || !card.topic.trim().endsWith('.')) out.push('Part 2: the card\'s topic is one sentence that starts with "Describe"');
  if (/\d/.test(card.topic) || names(card.topic).length) out.push('Part 2: the card\'s topic has a figure or a name');
  if (card.points.length < f.part2.points.min || card.points.length > f.part2.points.max) out.push(`Part 2: ${card.points.length} points, not ${f.part2.points.min}-${f.part2.points.max}`);
  card.points.forEach((p, i) => {
    const last = i === card.points.length - 1;
    if (last ? !/^and explain\b/.test(p) : !/^[a-z]/.test(p)) out.push(`Part 2 point ${i + 1}: ${last ? 'the last point starts with "and explain"' : 'a point starts with a lower-case word'}`);
    if (/[.?!]$/.test(p.trim())) out.push(`Part 2 point ${i + 1}: no full stop or question mark at the end`);
  });
  if (card.followUps.length < f.part2.followUps.min || card.followUps.length > f.part2.followUps.max) out.push(`Part 2: ${card.followUps.length} follow-up questions, not ${f.part2.followUps.min}-${f.part2.followUps.max}`);
  card.followUps.forEach((q, k) => out.push(...questionProblems(`Part 2 follow-up ${k + 1}`, q, ids)));
  const p3 = test.part3.questions;
  if (!test.part3.theme.trim()) out.push('Part 3: no theme');
  out.push(...lineProblems('Part 3 intro', test.part3.intro, ids));
  if (p3.length < f.part3.questions.min || p3.length > f.part3.questions.max) out.push(`Part 3: ${p3.length} questions, not ${f.part3.questions.min}-${f.part3.questions.max}`);
  p3.forEach((q, k) => out.push(...questionProblems(`Part 3 question ${k + 1}`, q, ids)));
  const seen = new Map<string, string>();
  for (const {question} of speakingQuestions(test)) {
    const norm = question.text.toLowerCase().replace(/[^a-z ]/g, '').trim();
    if (seen.has(norm)) out.push(`question "${question.text}" asked twice`);
    seen.set(norm, question.id);
  }
  return out;
}

/** Library checks (P7.12 §6, §13): every test well formed, no topic repeated between tests, examiners' accents rotate. */
export function checkSpeakingLibrary(tests: SpeakingTest[]): string[] {
  const out: string[] = [];
  const keys = new Set<string>();
  const topics = new Map<string, string>();
  tests.forEach((t, i) => {
    out.push(...checkSpeakingTest(t).map(p => `${t.key}: ${p}`));
    if (keys.has(t.key)) out.push(`${t.key}: key used twice`);
    keys.add(t.key);
    for (const topic of [...t.part1.slice(1).map(p => p.topic), t.part2.topic, t.part3.theme]) {
      const norm = topic.toLowerCase().replace(/[^a-z ]/g, '').trim();
      if (topics.has(norm)) out.push(`${t.key}: topic "${topic}" is also in ${topics.get(norm)}`);
      topics.set(norm, t.key);
    }
    if (i > 0 && tests[i - 1].examiner.accent === t.examiner.accent) out.push(`${t.key}: the same accent as ${tests[i - 1].key}; examiners rotate`);
  });
  return out;
}
