import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  canRerecord, canShowText, checkSpeakingLibrary, checkSpeakingTest, fluency, pickRecordingType, RECORDING_RETENTION, recordingContainer,
  speakingQuestions, speakingSaid, type SpeakingTest,
} from '../src/index.js';

// Our own test (written for the tests); shared with MultiAdmin's SpeakingForm tests.
const fixture = JSON.parse(readFileSync(new URL('./fixtures/speaking-test.json', import.meta.url), 'utf8')) as {test: SpeakingTest};
const sample = (): SpeakingTest => structuredClone(fixture.test);

test('the shared test is well formed and asks its questions in order', () => {
  assert.deepEqual(checkSpeakingTest(sample()), []);
  const qs = speakingQuestions(sample());
  assert.equal(qs.length, 12 + 1 + 6);
  assert.deepEqual([qs[0].part, qs[12].part, qs[13].part], [1, 2, 3]);
});

test('the examiner says the fixed lines and each topic\'s opening line, in order, once each', () => {
  const said = speakingSaid(sample());
  assert.equal(said.length, 1 + 3 * (1 + 4) + 3 + 1 + 1 + 6 + 1);
  assert.equal(said.filter(s => s.kind === 'question').length, speakingQuestions(sample()).length);
  assert.deepEqual([said[0].said.id, said[1].said.id, said[16].said.id, said[17].said.id, said[18].said.id, said.at(-1)?.said.id],
    ['open', 'p1-work-intro', 'card-intro', 'card-start', 'card-stop', 'close']);
  assert.equal(new Set(said.map(s => s.said.id)).size, said.length);
});

test('form checks find what a Speaking test must not have', () => {
  const cases: [string, (t: SpeakingTest) => void, RegExp][] = [
    ['three questions in a topic', t => { t.part1[1].questions.pop(); }, /Part 1 topic 2: 3 questions, not 4/],
    ['two topics', t => { t.part1.pop(); }, /Part 1: 2 topics, not 3/],
    ['no question mark', t => { t.part1[0].questions[0].text = 'Tell me about your work.'; }, /a question ends with "\?"/],
    ['a figure', t => { t.part3.questions[0].text = 'Why do 9 people out of 10 enjoy travelling?'; }, /figures are said in words/],
    ['a name', t => { t.part3.questions[1].text = 'Would you rather travel with Anna or alone?'; }, /a name \(Anna\)/],
    ['too long', t => { t.part3.questions[2].text = `Why ${'do people really '.repeat(9)}travel?`; }, /words, not 4-25/],
    ['an id used twice', t => { t.part3.questions[1].id = 'p3-travel-1'; }, /id "p3-travel-1" used twice/],
    ['a question asked twice', t => { t.part3.questions[5].text = 'Why do you think people enjoy travelling?'; }, /asked twice/],
    ['the card is not "Describe"', t => { t.part2.topic = 'Talk about a trip.'; }, /starts with "Describe"/],
    ['the last point', t => { t.part2.points[3] = 'why you remember it'; }, /the last point starts with "and explain"/],
    ['a point with a full stop', t => { t.part2.points[0] = 'where you went.'; }, /no full stop/],
    ['no follow-up', t => { t.part2.followUps = []; }, /0 follow-up questions, not 1-2/],
    ['five Part 3 questions', t => { t.part3.questions = t.part3.questions.slice(0, 5); }, /Part 3: 5 questions, not 6-8/],
    ['the Listening narrator', t => { t.examiner.voice = 'UEKYgullGqaF0keqT8Bu'; }, /the examiner is the Listening narrator/],
    ['a bad key', t => { t.key = 'speaking-1'; }, /is not s<number>/],
    ['a fixed line reworded', t => { t.frames.cardStart.text = 'Please start now.'; }, /the examiner's line "cardStart" is not the fixed one/],
    ['a topic without its line', t => { delete (t.part1[2] as Partial<SpeakingTest['part1'][number]>).intro; }, /Part 1 topic 3 intro: missing/],
    ['a line that asks', t => { t.part3.intro.text = 'Shall we talk about travel more generally?'; }, /Part 3 intro: a line ends with "\." \(it asks nothing\)/],
    ['a line id used by a question', t => { t.part1[1].intro.id = 'p1-work-1'; }, /id "p1-work-1" used twice/],
  ];
  for (const [name, change, expected] of cases) {
    const t = sample();
    change(t);
    assert.match(checkSpeakingTest(t).join('\n'), expected, name);
  }
  // "I" is not a name.
  const t = sample();
  t.part1[0].questions[0].text = 'Do you think I could ask about your work?';
  assert.deepEqual(checkSpeakingTest(t), []);
});

test('a library repeats no topic and rotates the examiners', () => {
  const a = sample();
  const b = sample();
  b.key = 's1';
  b.part1.forEach((t, i) => t.questions.forEach((q, k) => { q.id = `b-${i}-${k}`; }));
  b.part2.followUps[0].id = 'b-f';
  b.part3.questions.forEach((q, k) => { q.id = `b-3-${k}`; });
  const problems = checkSpeakingLibrary([a, b]).join('\n');
  assert.match(problems, /s1: topic "Weekends" is also in s0/);
  assert.match(problems, /s1: topic "Describe a trip you remember well\." is also in s0/);
  assert.match(problems, /s1: the same accent as s0; examiners rotate/);
  assert.doesNotMatch(problems, /Work or studies/, 'the first topic of Part 1 is about the learner in every test');
});

test('repeat, text and recording again follow the mode (owner, P7.12 §13)', () => {
  assert.deepEqual([canShowText('test'), canShowText('part'), canRerecord('test'), canRerecord('part')], [false, true, false, true]);
  assert.equal(RECORDING_RETENTION.default, 'delete_after_feedback');
});

test('the browser records Opus in WebM, else AAC in MP4', () => {
  assert.equal(pickRecordingType(t => t.startsWith('audio/webm')), 'audio/webm;codecs=opus');
  assert.equal(pickRecordingType(t => t === 'audio/mp4'), 'audio/mp4');
  assert.equal(pickRecordingType(() => false), null);
  assert.deepEqual(['audio/webm;codecs=opus', 'audio/mp4;codecs=mp4a.40.2', 'audio/x-m4a', 'audio/ogg'].map(recordingContainer), ['webm', 'mp4', 'mp4', null]);
});

test('fluency counts words a minute of speaking time and long pauses', () => {
  assert.deepEqual(fluency(120, 60_000, [800, 2100, 3500, 2000]), {words: 120, speakingMs: 60_000, wordsPerMinute: 120, longPauses: 2});
  assert.equal(fluency(4, 3_000, []).wordsPerMinute, null, 'too short to say');
});

test('library v1: the pilot s1 and s2 are published, well formed, rotate the examiners and every line is voiced', () => {
  const lib = JSON.parse(readFileSync(new URL('../library/ielts-speaking.v1.json', import.meta.url), 'utf8')) as {libraryKey: string; version: string; tests: SpeakingTest[]};
  assert.deepEqual([lib.libraryKey, lib.version, lib.tests.map(t => t.key)], ['ielts-speaking', 'v1', ['s1', 's2']]);
  assert.deepEqual(checkSpeakingLibrary(lib.tests), []);
  for (const t of lib.tests) {
    assert.equal(t.status, 'published');
    for (const {said} of speakingSaid(t)) {
      assert.ok(said.audio && /^exam\/speaking\/[0-9a-f]{64}\.mp3$/.test(said.audio.file) && said.audio.file.includes(said.audio.sha256) && said.audio.bytes > 0, `${t.key} ${said.id} voiced`);
    }
  }
  assert.deepEqual(lib.tests.map(t => [t.examiner.accent, t.examiner.gender]), [['british', 'male'], ['australian', 'female']]);
});

test('library v2: s3-s10 are published and voiced, and with v1 no topic repeats and the examiners rotate', () => {
  const read = (v: string) => JSON.parse(readFileSync(new URL(`../library/ielts-speaking.${v}.json`, import.meta.url), 'utf8')) as {libraryKey: string; version: string; tests: SpeakingTest[]};
  const [v1, v2] = [read('v1'), read('v2')];
  assert.deepEqual([v2.libraryKey, v2.version, v2.tests.map(t => t.key)], ['ielts-speaking', 'v2', ['s3', 's4', 's5', 's6', 's7', 's8', 's9', 's10']]);
  assert.deepEqual(checkSpeakingLibrary([...v1.tests, ...v2.tests]), []);
  for (const t of v2.tests) {
    assert.equal(t.status, 'published');
    for (const {said} of speakingSaid(t)) {
      assert.ok(said.audio && /^exam\/speaking\/[0-9a-f]{64}\.mp3$/.test(said.audio.file) && said.audio.file.includes(said.audio.sha256) && said.audio.bytes > 0, `${t.key} ${said.id} voiced`);
    }
  }
  const all = [...v1.tests, ...v2.tests];
  assert.ok(all.every((t, i) => i === 0 || t.examiner.gender !== all[i - 1].examiner.gender), 'male and female examiners alternate');
  assert.deepEqual(new Set(all.map(t => t.examiner.accent)), new Set(['british', 'australian', 'new_zealand', 'north_american']));
});
