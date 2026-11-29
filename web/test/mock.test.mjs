import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {chromium} from 'playwright';
import {catalogFixture, json, problem, profileFixture, startApp, startMock} from './harness.mjs';

// PLAN 5.4: the full mock exam — the start page, straight into the first part, the Speaking window and the summary by part.
const TOKEN = '41|mock-session-fixture';
const range = (low, high) => ({precision: 'approximate', low, high});
const iso = () => new Date().toISOString();

test('Mock exam: start, the next part at once, Speaking or not, the summary by part', {timeout: 240000}, async t => {
  const uuid = randomUUID();
  const listening = {uuid: randomUUID(), status: 'started', mode: 'test', part: null, question_type: null, timer_mode: 'strict', duration_ms: 1800000,
    test: {uuid: randomUUID(), title: 'Listening practice test 3'}, started_at: iso(), deadline_at: iso(), submitted_at: null, server_time: iso(), correct: null, total: null, estimate: null};
  const reading = {uuid: randomUUID(), status: 'submitted', mode: 'test', section: null, question_type: null, timer_mode: 'strict', duration_seconds: 3600,
    test: {uuid: randomUUID(), title: 'General Training Reading practice test 2', exam_key: 'ielts-general-training'}, started_at: iso(), deadline_at: iso(), submitted_at: iso(),
    server_time: iso(), correct: 31, total: 40, estimate: range(6.5, 7.5)};
  const writing = {uuid: randomUUID(), status: 'submitted', deadline_at: iso(), submitted_at: iso(), summary: {status: 'complete', calibration: 'uncalibrated', weights: null,
    writing: range(6, 7), tasks: [{task_key: 'task-1', status: 'assessed', attempt: randomUUID(), estimate: range(6, 7)}, {task_key: 'task-2', status: 'assessed', attempt: randomUUID(), estimate: range(6, 7)}]}};
  const base = {uuid, exam_key: 'ielts-general-training', status: 'started', stage: 'listening', speaking_skipped: false, created_at: iso(), written_at: null,
    speaking_until: null, finished_at: null, server_time: iso(), listening, reading: null, writing: null, speaking: null};
  const state = {mock: null, calls: [], blockers: {'ielts-academic': ['writing_unavailable'], 'ielts-general-training': []}};
  const api = await startMock(t, ({method, path, headers, body}) => {
    if (path === 'catalog') return json(200, catalogFixture);
    if (path === 'auth/login') return json(200, {user: {email: 'learner@example.test', name: null, has_password: true}, account_state: 'active', session_token: TOKEN, expires_at: new Date(Date.now() + 3600e3).toISOString()});
    if (headers.authorization !== `Bearer ${TOKEN}`) return problem(401, 'exams_unauthenticated');
    if (path === 'auth/me') return json(200, {user: {email: 'learner@example.test', name: null, has_password: true}, account_state: 'active'});
    if (path === 'profile') return json(200, {profile: profileFixture({target_exam_key: 'ielts-general-training'})});
    if (path === 'entitlements') return json(200, {plan: 'free', period: {start: '2026-11-01', end: '2026-12-01'}, assessments: {limit: 2, used: 0, pending: 0, remaining: 2}, concurrent: 1,
      mock_exams: {enabled: true}});
    if (path.startsWith('attempts?')) return json(200, {attempts: [], page: 1, per_page: 5, total: 0});
    if (path === 'listening' && method === 'GET') return json(200, {enabled: true, usage: {enabled: true, limit: 2, used: 0, remaining: 2}, tests: [],
      sound_check: {text: 'This is a sound check.', duration_ms: 4000, url: 'https://audio.test/sound.mp3'}, open: null, attempts: []});
    if (path === 'mock-exams' && method === 'GET') return json(200, {enabled: true, exam_key: 'ielts-general-training', blockers: state.blockers, resume_minutes: 30, speaking_days: 7,
      open: null, mock_exams: []});
    if (path === 'mock-exams' && method === 'POST') {
      state.calls.push(['start', body.exam_key]);
      state.mock = {...base};
      return json(201, {mock_exam: state.mock});
    }
    const m = /^mock-exams\/([0-9a-f-]{36})(?:\/(next|speaking|skip|abandon))?$/.exec(path);
    if (m && state.mock) {
      if (m[2]) state.calls.push([m[2]]);
      if (m[2] === 'speaking') return problem(409, 'exams_speaking_notice_required');
      if (m[2] === 'skip') state.mock = {...state.mock, status: 'completed', stage: 'done', speaking_skipped: true, finished_at: iso()};
      return json(200, {mock_exam: state.mock});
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

  // The menu shows the mock exam while it is on.
  await page.getByRole('navigation', {name: 'Sections'}).getByRole('link', {name: 'Mock exam'}).click();
  await page.waitForURL(`${origin}/en/ielts/mock`);
  assert.equal(await page.locator('.mock-plan li').count(), 4);
  await page.getByText('A break of more than 30 minutes between parts stops the mock exam', {exact: false}).waitFor();
  assert.equal(await page.locator('.mock-sound audio').getAttribute('src'), 'https://audio.test/sound.mp3');
  // What stops a start is said per exam; the profile's exam is chosen.
  assert.equal(await page.getByRole('radio', {name: 'IELTS General Training'}).isChecked(), true);
  await page.getByRole('radio', {name: 'IELTS Academic'}).check();
  await page.getByRole('alert').filter({hasText: 'Writing cannot be assessed for this exam yet.'}).waitFor();
  assert.equal(await page.getByRole('button', {name: 'Start the mock exam'}).isDisabled(), true);
  await page.getByRole('radio', {name: 'IELTS General Training'}).check();

  // Start: straight into Listening.
  await page.getByRole('button', {name: 'Start the mock exam'}).click();
  await page.waitForURL(`${origin}/en/ielts/listening/${listening.uuid}`);
  assert.deepEqual(state.calls, [['start', 'ielts-general-training'], ['next']]);

  // After Writing: the Speaking window; Speaking needs the recording consent first; finishing without it shows the summary.
  state.mock = {...base, stage: 'speaking', listening: {...listening, status: 'submitted', submitted_at: iso(), correct: 18, total: 40, estimate: null},
    reading, writing, written_at: iso(), speaking_until: new Date(Date.now() + 7 * 86400e3).toISOString()};
  await page.goto(`${origin}/en/ielts/mock/${uuid}`);
  await page.getByText('Listening, Reading and Writing are done. Take Speaking by', {exact: false}).waitFor();
  await page.getByRole('button', {name: 'Take Speaking'}).click();
  await page.getByRole('alert').filter({hasText: 'Speaking needs your consent to recording first.'}).waitFor();
  assert.equal(await page.getByRole('link', {name: 'Open Speaking to read it'}).getAttribute('href'), '/en/ielts/speaking');
  await page.getByRole('button', {name: 'Finish without Speaking'}).click();
  await page.getByRole('heading', {name: 'Mock exam: results by part'}).waitFor();
  await page.getByText('The mock exam is finished. Results by part are below.').waitFor();
  const parts = page.locator('.mock-part');
  assert.match(await parts.nth(0).textContent(), /Listening.*done.*18 of 40 · below the lowest range · Review/);
  assert.match(await parts.nth(1).textContent(), /Reading.*done.*31 of 40 · ≈ 6\.5–7\.5 approximate · Review/);
  assert.match(await parts.nth(2).textContent(), /Writing.*done.*≈ 6–7 approximate · Review/);
  assert.match(await parts.nth(3).textContent(), /Speaking.*not taken/);
  assert.equal(await parts.nth(2).getByRole('link', {name: 'Review'}).getAttribute('href'), `/en/ielts/writing/simulation/${writing.uuid}`);
  await page.getByText('There is no overall band', {exact: false}).waitFor();
  assert.equal(await page.getByRole('button', {name: 'Leave the mock exam'}).count(), 0);
});
