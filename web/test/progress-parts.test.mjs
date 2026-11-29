import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {catalogFixture, json, problem, profileFixture, startApp, startMock} from './harness.mjs';

// PLAN 5.1–5.2: Reading, Listening and Speaking on the progress page; a weak question type opens a drill with the same review.
const TOKEN = '41|progress-parts-session-fixture';
const library = JSON.parse(readFileSync(new URL('../../packages/exam-domain/library/ielts-reading-academic.v1.json', import.meta.url), 'utf8'));
const source = library.tests[0];
const section = source.sections[1];
const headings = section.groups.filter(g => g.type === 'matching_headings');
const TEST = {uuid: randomUUID(), title: source.title, exam_key: 'ielts-academic'};
const iso = day => `2026-11-${String(day).padStart(2, '0')}T10:00:00+00:00`;
const range = (low, high) => ({precision: 'approximate', low, high});
const summary = (over = {}) => ({uuid: randomUUID(), status: 'submitted', mode: 'test', section: null, question_type: null, timer_mode: 'soft', duration_seconds: 3600,
  test: TEST, started_at: iso(20), deadline_at: null, submitted_at: iso(20), server_time: iso(29), correct: 30, total: 40, estimate: null, ...over});

test('Progress of every part, and a drill of a weak question type', {timeout: 240000}, async t => {
  const state = {drills: [], attempt: null, lists: []};
  const overview = {
    rule: {window: 40, min_answers: 5, weak_below_percent: 60},
    reading: {enabled: true, exam_key: 'ielts-academic',
      attempts: [summary({mode: 'drill', section: 2, question_type: 'true_false_not_given', submitted_at: iso(25), correct: 4, total: 5}),
        summary({mode: 'section', section: 3, submitted_at: iso(22), correct: 7, total: 14})],
      tests: [summary({submitted_at: iso(10), correct: 25, total: 40, estimate: range(5.5, 6.5)}), summary({submitted_at: iso(20), correct: 28, total: 40, estimate: range(6, 7)})],
      types: [
        {type: 'matching_headings', correct: 2, total: 12, percent: 17, weak: true, drill: true},
        {type: 'short_answer', correct: 1, total: 6, percent: 17, weak: true, drill: true},
        {type: 'true_false_not_given', correct: 9, total: 12, percent: 75, weak: false, drill: true},
      ]},
    listening: {enabled: true, attempts: [], tests: [], types: []},
    speaking: {enabled: true,
      skills: [{skill_key: 'grammar.articles', status: 'focus', per_100_words: 1.5, mistakes: 4, trend: 'improving', confidence: 'medium'},
        {skill_key: 'grammar.prepositions', status: 'ok', per_100_words: 0.3, mistakes: 1, trend: 'new', confidence: 'low'}],
      attempts: [{uuid: randomUUID(), test: {uuid: randomUUID(), title: 'Speaking practice test 3'}, mode: 'part', part: 2, status: 'ready', created_at: iso(28), submitted_at: iso(28), finished_at: iso(28)}],
      feedback_attempts: 2,
      mistakes: [{category: 'tense', count: 3, example: {quote: 'I have read it last month', correction: 'I read it last month'}},
        {category: 'article', count: 1, example: {quote: 'in the nature', correction: 'in nature'}}],
      vocabulary_notes: 3, answers: {total: 3, off_topic: 1, undeveloped: 1},
      fluency: [{uuid: randomUUID(), finished_at: iso(20), parts: [{part: 1, words_per_minute: 100, long_pauses: 3}]},
        {uuid: randomUUID(), finished_at: iso(28), parts: [{part: 1, words_per_minute: 120, long_pauses: 1}, {part: 3, words_per_minute: null, long_pauses: 0}]}]},
  };
  const view = () => {
    const a = state.attempt;
    const base = {uuid: a.uuid, status: a.status, mode: 'drill', section: 2, question_type: 'matching_headings', timer_mode: 'soft', duration_seconds: 540, test: TEST,
      started_at: iso(29), deadline_at: new Date(Date.now() + 540e3).toISOString(), submitted_at: a.status === 'submitted' ? iso(29) : null, server_time: new Date().toISOString()};
    if (a.status !== 'submitted') {
      return {...base, sections: [{position: 2, title: section.title, text: section.text, groups: headings.map(g => ({type: g.type, instruction: g.instruction, options: g.options,
        questions: g.questions.map(q => ({numbers: q.numbers, prompt: q.prompt}))}))}], answers: {}, revision: 0};
    }
    const rows = headings.flatMap(g => g.questions.map(q => ({number: q.numbers[0], given: null, correct: false, expected: q.answer[0]})));
    return {...base, sections: [{position: 2, title: section.title, text: section.text, groups: headings}], answers: {}, revision: 0,
      result: {correct: 0, total: rows.length, questions: rows, by_type: [{type: 'matching_headings', correct: 0, total: rows.length}]}, estimate: null};
  };
  const api = await startMock(t, ({method, path, headers, body}) => {
    if (path === 'catalog') return json(200, catalogFixture);
    if (path === 'auth/login') return json(200, {user: {email: 'learner@example.test', name: null, has_password: true}, account_state: 'active', session_token: TOKEN, expires_at: new Date(Date.now() + 3600e3).toISOString()});
    if (headers.authorization !== `Bearer ${TOKEN}`) return problem(401, 'exams_unauthenticated');
    if (path === 'auth/me') return json(200, {user: {email: 'learner@example.test', name: null, has_password: true}, account_state: 'active'});
    if (path === 'profile') return json(200, {profile: profileFixture({target_exam_key: 'ielts-academic'})});
    if (path === 'entitlements') return json(200, {plan: 'free', period: {start: '2026-11-01', end: '2026-12-01'}, assessments: {limit: 2, used: 0, pending: 0, remaining: 2}, concurrent: 1});
    if (path.startsWith('attempts?')) return json(200, {attempts: [], page: 1, per_page: 5, total: 0});
    if (path === 'skills') return json(200, {skills: [], criteria_trend: []});
    // PLAN 5.3: without essays, a practice step from the speaking feedback.
    if (path === 'recommendations') return json(200, {recommendations: [{uuid: randomUUID(), kind: 'practice', status: 'open', skill: 'grammar.articles', attempt: null,
      practice_task: null, finding_ids: [], words: null, source: 'speaking', created_at: null}]});
    if (path === 'practice/skills') return json(200, {skills: ['grammar.articles', 'vocabulary.collocations']});
    if (path === 'progress') return json(200, overview);
    if (path === 'reading/drills' && method === 'POST') {
      state.drills.push(body);
      if (body.type === 'short_answer') return problem(409, 'exams_drill_none');
      state.attempt = {uuid: randomUUID(), status: 'started'};
      return json(201, {attempt: view()});
    }
    // PLAN 5.5: words of the attempt for a GoNative list.
    const words = /^reading\/attempts\/([0-9a-f-]{36})\/vocabulary(\/list)?$/.exec(path);
    if (words) {
      if (words[2]) {
        state.lists.push(body);
        return json(201, {list: {lesson_id: 7, name: 'IELTS Reading 2026-11-29', words: 1, url: 'https://gonative.test/courses/1/7'}, quota: {tier: 'free', limit: 100, remaining: 99}});
      }
      return json(200, {words: [{dictionary_id: 11, word: 'erosion', translation: null, level: 'B2', question: 3}, {dictionary_id: 12, word: 'tourism', translation: null, level: 'B1', question: null}],
        list: null, quota: {tier: 'free', limit: 100, remaining: 100}});
    }
    const m = /^reading\/attempts\/([0-9a-f-]{36})(?:\/(answers|submit|abandon))?$/.exec(path);
    if (m && state.attempt?.uuid === m[1]) {
      if (m[2] === 'answers') return json(200, {revision: 1, server_time: new Date().toISOString()});
      if (m[2] === 'submit') state.attempt.status = 'submitted';
      return json(200, {attempt: view()});
    }
    return problem(404, 'not_found');
  });
  const {origin} = await startApp(t, api.url);
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await (await browser.newContext({viewport: {width: 1280, height: 900}})).newPage();
  await page.goto(`${origin}/en/login`);
  await page.getByLabel('Email').fill('learner@example.test');
  await page.getByLabel('Password', {exact: true}).fill('correct-password');
  await page.getByRole('button', {name: 'Sign in'}).click();
  await page.waitForURL(`${origin}/en/ielts/writing`);

  await page.goto(`${origin}/en/ielts/progress`);
  const jump = page.getByRole('navigation', {name: 'Parts of the exam'});
  assert.deepEqual(await jump.getByRole('link').allTextContents(), ['Writing', 'Reading', 'Listening', 'Speaking']);
  // Without essays the next steps still show a step from speech (PLAN 5.3).
  const steps = page.getByRole('region', {name: 'What to do next'});
  assert.deepEqual(await steps.locator('.step p').allTextContents(), ['Practise “Articles” with exercises from the bank: a frequent mistake in your spoken answers.']);
  // Writing without essays keeps its own empty state; the other parts stand on their own.
  await page.getByText('Your progress appears here after your first assessed essay.').waitFor();

  // Reading: the latest full-test range (approximate, ADR-003), the types with weak spots first, the recent attempts.
  const reading = page.getByRole('region', {name: 'Reading'});
  await reading.getByText('An approximate range comes only from a full test of 40 questions.', {exact: false}).waitFor();
  assert.deepEqual(await reading.locator('.trend-card .range-value').allTextContents(), ['≈ 6–7']);
  await reading.getByText('latest, approximate').waitFor();
  assert.equal(await reading.locator('.range-chart rect.bar').count(), 2);
  assert.match(await reading.locator('.progress-tests li').nth(1).textContent(), /28 of 40 · ≈ 6–7/);
  await reading.getByText('The last 40 answers of each type. A weak spot is under 60% correct once there are at least 5 answers.').waitFor();
  const rows = reading.locator('.progress-types tbody tr');
  assert.equal(await rows.count(), 3);
  assert.match(await rows.nth(0).textContent(), /Matching headings.*Weak spot.*2 \/ 12.*17%/);
  assert.equal(await rows.nth(2).getByRole('button').count(), 0, 'no drill offered for a type that is not weak');
  assert.match(await reading.locator('.progress-attempts li').nth(0).textContent(), /drill: True \/ False \/ Not Given · .* · 4 of 5/);
  assert.match(await reading.locator('.progress-attempts li').nth(1).textContent(), /Passage 3/);

  // Listening is on but unused: its own empty state with the way in.
  const listening = page.getByRole('region', {name: 'Listening'});
  await listening.getByText('Your Listening results appear here after your first test or part.').waitFor();
  assert.equal(await listening.getByRole('link', {name: 'Open Listening'}).getAttribute('href'), '/en/ielts/listening');

  // Speaking: no band; grammar by category with the latest example, the answers, the pace by part, the history.
  const speaking = page.getByRole('region', {name: 'Speaking'});
  await speaking.getByText('No band for Speaking', {exact: false}).waitFor();
  await speaking.getByText('From the feedback on your last 2 attempts.').waitFor();
  assert.match(await speaking.locator('.speaking-mistakes li').nth(0).textContent(), /Tenses · 3 times.*Latest example: I have read it last month → I read it last month/);
  // The same mistakes as skills per 100 spoken words, with practice from the bank where it can train them.
  const spokenSkills = speaking.locator('.skill');
  assert.equal(await spokenSkills.count(), 1, 'skills without a problem are not listed');
  assert.match(await spokenSkills.first().textContent(), /Articles.*Work on this.*1\.5 per 100 spoken words.*improving/);
  await spokenSkills.first().getByRole('button', {name: 'Practise'}).waitFor();
  await speaking.getByText('Vocabulary to improve: 3. Answers off the topic: 1 of 3; not developed: 1 of 3.').waitFor();
  assert.deepEqual(await speaking.locator('.speaking-pace tbody tr').nth(1).locator('td').allTextContents(), ['120 wpm · 1 long pause', '—', '—']);
  assert.match(await speaking.locator('.progress-attempts li').first().textContent(), /Speaking practice test 3 · Part 2 · .* · feedback ready/);

  // A weak type with nothing left to drill says so and stays on the page.
  await rows.nth(1).getByRole('button', {name: 'Practise these questions'}).click();
  await rows.nth(1).getByRole('alert').filter({hasText: 'There are no questions of this type to practise yet.'}).waitFor();

  // The drill: one passage with only the groups of the type, then the same review, no band, and more of the same.
  await rows.nth(0).getByRole('button', {name: 'Practise these questions'}).click();
  await page.waitForURL(/\/en\/ielts\/reading\/[0-9a-f-]{36}$/);
  assert.deepEqual(state.drills.map(d => d.type), ['short_answer', 'matching_headings']);
  await page.getByText(`${TEST.title} · drill: Matching headings`).waitFor();
  assert.equal(await page.getByText('This text is from', {exact: false}).count(), 0, 'the own exam is not flagged');
  assert.equal(await page.locator('.reading-group').count(), headings.length);
  await page.getByRole('button', {name: 'Submit answers'}).click();
  await page.getByRole('dialog').getByRole('button', {name: 'Submit', exact: true}).click();
  await page.getByRole('heading', {name: 'Your result'}).waitFor();
  await page.getByText('A drill has no band: it trains one question type on one text.').waitFor();
  assert.equal(await page.getByRole('link', {name: 'Back to progress'}).getAttribute('href'), '/en/ielts/progress#reading');
  // Words for GoNative: from the wrong answers (with their question) first, then the text; untick one, the list is made once.
  const words = page.locator('#words');
  assert.deepEqual(await words.locator('.word-choices li').allTextContents(), ['erosion · question 3', 'tourism']);
  await words.getByRole('checkbox').nth(1).uncheck();
  await words.getByRole('button', {name: /Add 1/}).click();
  await words.getByText('IELTS Reading 2026-11-29', {exact: false}).waitFor();
  assert.deepEqual(state.lists, [{dictionary_ids: [11]}]);
  const first = state.attempt.uuid;
  await page.getByRole('button', {name: 'More of these questions'}).click();
  await page.waitForURL(url => state.attempt.uuid !== first && url.pathname.endsWith(state.attempt.uuid));
  assert.equal(state.drills.length, 3);
  await page.getByText(`${TEST.title} · drill: Matching headings`).waitFor();
});
