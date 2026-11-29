import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {catalogFixture, json, problem, profileFixture, startApp, startMock} from './harness.mjs';

// P7.12: IELTS Speaking practice — the recording notice and setting, Part 2 alone with the card's preparation minute, the
// recorded answers uploaded one by one through the BFF (a fake microphone), the submit, "preparing", then the feedback.
const TOKEN = '41|speaking-session-fixture';
const fixture = JSON.parse(readFileSync(new URL('../../packages/exam-domain/test/fixtures/speaking-test.json', import.meta.url), 'utf8')).test;
const TEST = {uuid: randomUUID(), title: fixture.title};

test('Speaking: notice, one part recorded answer by answer, the submit and the feedback', {timeout: 240000}, async t => {
  const state = {settings: {retention: 'delete_after_feedback', notice_accepted: false}, attempt: null, uploads: [], polls: 0};
  // The examiner's lines come in order; without a voiced file (a review test) the page passes over them.
  const line = l => ({key: l.id, part: 2, kind: 'line', topic: null, text: l.text, card: null, audio: null, audio_ms: null});
  const items = [
    line(fixture.frames.cardIntro),
    {key: 'card', part: 2, kind: 'card', topic: null, text: fixture.part2.topic, card: {points: fixture.part2.points}, audio: null, audio_ms: null},
    line(fixture.frames.cardStart),
    line(fixture.frames.cardStop),
    ...fixture.part2.followUps.map(q => ({key: q.id, part: 2, kind: 'question', topic: null, text: q.text, card: null, audio: null, audio_ms: null})),
  ];
  const view = () => {
    const a = state.attempt;
    const ready = a.status === 'ready';
    return {uuid: a.uuid, test: TEST, mode: 'part', part: 2, status: a.status, created_at: a.created_at, submitted_at: a.submitted_at, finished_at: ready ? a.submitted_at : null,
      part3_mode: 'prepared', retention: state.settings.retention, error: null, can_show_text: true, can_rerecord: true, repeats_per_question: 1,
      max_seconds: {1: 70, 2: 135, 3: 70}, recordings_deleted: ready,
      items: items.map(i => ({...i, answer: a.answers[i.key] ? {takes: 1, repeats: 0, text_shown: false, duration_ms: a.answers[i.key],
        recording: null, transcript: ready ? (i.kind === 'card' ? 'I went to the lake with my cousins and we was very happy.' : 'Yes I would like.') : null,
        fluency: ready ? {words: 12, speakingMs: 5000, wordsPerMinute: 144, longPauses: 0} : null} : null,
      ...(ready ? {feedback: i.kind === 'card'
        ? {grammar: [{quote: 'we was very happy', correction: 'we were very happy', category: 'agreement', explanation: 'With "we", use "were".'}],
          vocabulary: [{kind: 'improve', quote: 'very happy', suggestion: 'thrilled', note: 'A stronger word.'}],
          answer: {on_topic: true, developed: false, comment: 'You answered, but add why you remember it.'}, stronger: 'I went to a beautiful lake with my cousins, and we were thrilled.'}
        : {empty: true}} : {})})),
      fluency: ready ? {2: {answers: 2, words: 16, speakingMs: 9000, wordsPerMinute: 107, longPauses: 1, averageAnswerMs: 4500}} : null};
  };
  const summary = () => { const v = view(); return {uuid: v.uuid, test: v.test, mode: v.mode, part: v.part, status: v.status, created_at: v.created_at, submitted_at: v.submitted_at, finished_at: v.finished_at}; };
  const settings = () => ({...state.settings, options: ['delete_after_feedback', 'keep_7_days'], keep_days: 7, failed_hours: 24});

  const api = await startMock(t, ({method, path, headers, body}) => {
    if (path === 'catalog') return json(200, catalogFixture);
    if (path === 'auth/login') return json(200, {user: {email: 'learner@example.test', name: null, has_password: true}, account_state: 'active', session_token: TOKEN, expires_at: new Date(Date.now() + 3600e3).toISOString()});
    if (headers.authorization !== `Bearer ${TOKEN}`) return problem(401, 'exams_unauthenticated');
    if (path === 'auth/me') return json(200, {user: {email: 'learner@example.test', name: null, has_password: true}, account_state: 'active'});
    if (path === 'profile') return json(200, {profile: profileFixture({target_exam_key: 'ielts-academic'})});
    if (path === 'entitlements') return json(200, {plan: 'free', period: {start: '2026-11-01', end: '2026-12-01'}, assessments: {limit: 2, used: 0, pending: 0, remaining: 2}, concurrent: 1,
      speaking_tests: {enabled: true, limit: 1, used: state.attempt ? 1 : 0, remaining: state.attempt ? 0 : 1}});
    if (path.startsWith('attempts?')) return json(200, {attempts: [], page: 1, per_page: 5, total: 0});
    if (path === 'speaking' && method === 'GET') {
      return json(200, {enabled: true, feedback_enabled: true, usage: {enabled: true, limit: 1, used: state.attempt ? 1 : 0, remaining: state.attempt ? 0 : 1}, settings: settings(),
        tests: [{uuid: TEST.uuid, title: TEST.title, status: 'review', accent: 'british', card: fixture.part2.topic, part3_theme: fixture.part3.theme, questions: {1: 12, 2: 1, 3: 6}}],
        open: state.attempt?.status === 'started' ? summary() : null, attempts: state.attempt && state.attempt.status !== 'started' ? [summary()] : []});
    }
    if (path === 'speaking/settings' && method === 'PUT') {
      if (body.retention) state.settings.retention = body.retention;
      if (body.accept_notice) state.settings.notice_accepted = true;
      return json(200, {settings: settings()});
    }
    if (path === 'speaking/attempts' && method === 'POST') {
      assert.deepEqual(body, {test: TEST.uuid, mode: 'part', part: 2});
      state.attempt = {uuid: randomUUID(), status: 'started', answers: {}, created_at: new Date().toISOString(), submitted_at: null};
      return json(201, {attempt: view()});
    }
    const m = /^speaking\/attempts\/([0-9a-f-]{36})(?:\/(answers\/([a-z0-9-]+)|submit))?$/.exec(path);
    if (m && state.attempt?.uuid === m[1]) {
      const a = state.attempt;
      if (m[3]) {
        assert.match(headers['content-type'], /^multipart\/form-data/);
        const raw = body.multipart;
        assert.match(raw, /name="recording"; filename="answer\.(webm|m4a)"/);
        assert.match(raw, /Content-Type: audio\/(webm|mp4)/);
        const duration = Number(/name="duration_ms"\r\n\r\n(\d+)/.exec(raw)[1]);
        state.uploads.push({item: m[3], duration, textShown: /name="text_shown"\r\n\r\n(\d)/.exec(raw)[1]});
        a.answers[m[3]] = duration;
        return json(201, {attempt: view()});
      }
      if (m[2] === 'submit') {
        a.status = 'queued';
        a.submitted_at = new Date().toISOString();
        return json(202, {attempt: view()});
      }
      if (a.status === 'queued' && ++state.polls >= 2) a.status = 'ready';
      return json(200, {attempt: view()});
    }
    return problem(404, 'not_found');
  });
  const {origin} = await startApp(t, api.url);
  const browser = await chromium.launch({headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required']});
  t.after(() => browser.close());
  const context = await browser.newContext({viewport: {width: 1280, height: 900}, permissions: ['microphone']});
  const page = await context.newPage();

  await page.goto(`${origin}/en/login`);
  await page.getByLabel('Email').fill('learner@example.test');
  await page.getByLabel('Password', {exact: true}).fill('correct-password');
  await page.getByRole('button', {name: 'Sign in'}).click();
  await page.waitForURL(`${origin}/en/ielts/writing`);

  // The menu shows Speaking while it is on; the notice and the setting come before any attempt.
  await page.getByRole('navigation', {name: 'Sections'}).getByRole('link', {name: 'Speaking'}).click();
  await page.waitForURL(`${origin}/en/ielts/speaking`);
  await page.getByRole('heading', {name: TEST.title}).waitFor();
  await page.getByRole('heading', {name: 'Recording your answers'}).waitFor();
  assert.equal(await page.getByRole('button', {name: 'Full test'}).isDisabled(), true, 'no attempt before the notice');
  await page.getByRole('radio', {name: /^Keep 7 days/}).check();
  await page.waitForFunction(() => document.querySelector('input[value="keep_7_days"]')?.checked);
  assert.equal(state.settings.retention, 'keep_7_days');
  await page.getByRole('button', {name: 'Got it, start recording'}).click();
  await page.getByRole('button', {name: 'Full test'}).and(page.locator(':not([disabled])')).waitFor();

  // Part 2 alone: the microphone check, the card with a minute to prepare, then the talk.
  await page.getByRole('button', {name: 'This part only'}).nth(1).click();
  await page.waitForURL(/\/en\/ielts\/speaking\/[0-9a-f-]{36}$/);
  await page.getByRole('button', {name: 'Check'}).click();
  await page.getByRole('button', {name: 'I can hear it, start'}).click();
  await page.getByText(fixture.part2.topic).waitFor();
  await page.getByRole('timer').filter({hasText: /^Preparation time left: 0:5\d$/}).waitFor();
  await page.getByLabel('Notes (only for you, not sent)').fill('lake, cousins, boat');
  await page.getByRole('button', {name: 'Start speaking'}).click();
  await page.getByRole('timer').filter({hasText: /Recording · 0:0[1-9] \/ 2:00/}).waitFor();
  await page.getByRole('button', {name: 'Done'}).click();
  await page.getByText('Answer saved.').waitFor();
  assert.equal(state.uploads[0].item, 'card');
  assert.ok(state.uploads[0].duration >= 1000, 'the talk lasted at least a second');

  // The follow-up question (a review test: not voiced, so its text is shown), answered and saved.
  await page.getByRole('button', {name: 'Next question'}).click();
  await page.getByText(fixture.part2.followUps[0].text).waitFor();
  await page.getByRole('button', {name: 'Answer', exact: true}).click();
  await page.getByRole('timer').filter({hasText: /Recording · 0:0[1-9] \/ 1:00/}).waitFor();
  await page.getByRole('button', {name: 'Done'}).click();
  await page.getByText('Answer saved.').waitFor();
  assert.deepEqual(state.uploads.map(u => u.item), ['card', fixture.part2.followUps[0].id]);

  // The submit, the waiting page, then the feedback without a band.
  await page.getByRole('button', {name: 'Finish'}).click();
  await page.getByRole('button', {name: 'Send for feedback'}).click();
  await page.getByText(/^Preparing your feedback/).waitFor();
  await page.getByRole('heading', {name: 'Fluency in figures'}).waitFor({timeout: 30000});
  await page.getByText('I went to the lake with my cousins and we was very happy.').waitFor();
  await page.locator('.quote-wrong', {hasText: 'we was very happy'}).waitFor();
  await page.locator('.quote-right', {hasText: 'we were very happy'}).waitFor();
  await page.getByText('I went to a beautiful lake with my cousins, and we were thrilled.').waitFor();
  await page.getByText('107 words a minute, pauses over 2 seconds: 1, average answer 0:04').waitFor();
  assert.doesNotMatch(await page.locator('main').innerText(), /band \d/i);
});
