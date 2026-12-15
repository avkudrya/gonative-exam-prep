// "My requests" (support tickets) through the real BFF and pages, with a small stateful mock of the support desk.
// Run `npm run build` first. Message texts are personal data: the app must never print them.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {json, problem, profileFixture, startApp, startMock} from './harness.mjs';

const TOKEN = '21|support-session-fixture';
const PRIVATE = 'Private request text that must never reach the logs';
const ru = JSON.parse(readFileSync(new URL('../messages/ru.json', import.meta.url), 'utf8'));

function desk(t, {onboarded = true} = {}) {
  const state = {tickets: new Map(), writes: [], nextTicket: 1, nextMessage: 1, clock: 0, limited: false};
  const at = () => `2026-12-14T10:${String(state.clock++).padStart(2, '0')}:00+00:00`;
  const summary = ticket => ({id: ticket.id, subject: ticket.subject, state: ticket.state, created_at: ticket.created_at, last_message_at: ticket.messages.at(-1).created_at});
  const conversation = ticket => ({ticket: summary(ticket), messages: ticket.messages});
  state.answer = (id, body, {attachments = 0, close = false} = {}) => {
    const ticket = state.tickets.get(id);
    ticket.messages.push({id: state.nextMessage++, from: 'support', body, attachments, created_at: at()});
    ticket.state = close ? 'closed' : 'answered';
  };
  state.api = startMock(t, ({method, path, headers, body}) => {
    if (path === 'auth/login') {
      return json(200, {user: {email: 'learner@example.test', name: null, has_password: true}, account_state: 'active', session_token: TOKEN, expires_at: new Date(Date.now() + 3600e3).toISOString()});
    }
    if (headers.authorization !== `Bearer ${TOKEN}`) return problem(401, 'exams_unauthenticated');
    if (path === 'auth/me') return json(200, {user: {email: 'learner@example.test', name: null, has_password: true}, account_state: 'active'});
    if (path === 'profile') return json(200, {profile: profileFixture(onboarded ? {} : {age_confirmed: false, terms_accepted: false, onboarding_complete: false})});
    if (!path.startsWith('support/')) return problem(404, 'not_found');
    if (method === 'POST') state.writes.push({path, platform: headers['x-client-platform'], body});
    if (path === 'support/tickets' && method === 'GET') {
      return json(200, {tickets: [...state.tickets.values()].map(summary).sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))});
    }
    if (path === 'support/tickets' && method === 'POST') {
      if (state.limited) return problem(429, 'exams_rate_limited', {retry_after: 60});
      const created_at = at();
      const ticket = {id: state.nextTicket++, subject: body.subject, state: 'waiting', created_at,
        messages: [{id: state.nextMessage++, from: 'me', body: body.message, attachments: 0, created_at}]};
      state.tickets.set(ticket.id, ticket);
      return json(201, conversation(ticket));
    }
    const match = /^support\/tickets\/(\d+)(\/messages)?$/.exec(path);
    const ticket = match && state.tickets.get(Number(match[1]));
    if (!ticket) return problem(404, 'not_found');
    if (match[2] && method === 'POST') {
      ticket.messages.push({id: state.nextMessage++, from: 'me', body: body.message, attachments: 0, created_at: at()});
      ticket.state = 'waiting';
    }
    return json(200, conversation(ticket));
  });
  return state;
}

async function signedIn(t, origin, next) {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage({timezoneId: 'UTC'});
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${origin}/en/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel('Email').fill('learner@example.test');
  await page.getByLabel('Password', {exact: true}).fill('correct-password');
  await page.getByRole('button', {name: 'Sign in'}).click();
  await page.waitForURL(`${origin}/en${next}`);
  return {browser, page, errors};
}

test('a learner sends a request, reads the answer and reopens the solved request by writing again', {timeout: 180000}, async t => {
  const state = desk(t);
  const api = await state.api;
  const app = await startApp(t, api.url);
  const {origin} = app;
  const {browser, page, errors} = await signedIn(t, origin, '/support');
  const main = page.getByRole('main');

  await main.getByRole('heading', {level: 1, name: 'My requests'}).waitFor();
  assert.equal(await main.getByText(/Your questions to GoNative Exams support/).count(), 0);
  await main.getByText('You haven’t contacted support yet.', {exact: true}).waitFor();
  assert.match(await page.title(), /^My requests/);

  // The account menu links to the list.
  await page.getByRole('button', {name: 'Account menu'}).click();
  const menu = page.getByRole('navigation', {name: 'Account menu'});
  assert.deepEqual((await menu.locator('.menu-item').allTextContents()).map(text => text.trim()), ['Settings', 'My requests', 'Sign out']);
  await menu.getByRole('link', {name: 'My requests'}).click();
  await page.waitForURL(`${origin}/en/support`);

  await main.getByRole('link', {name: 'New request'}).click();
  await page.waitForURL(`${origin}/en/support/new`);
  await main.getByRole('heading', {level: 1, name: 'New request'}).waitFor();
  // No name, email or captcha: the session proves the account.
  assert.equal(await main.locator('input[type=email], input[name=name]').count(), 0);
  await main.getByLabel('Subject').fill('  Audio is silent  ');
  const message = main.getByLabel('Message', {exact: true});
  await message.fill(`${PRIVATE}\non the Listening page.`);
  await main.getByText(`${PRIVATE.length + 23} / 5,000`, {exact: true}).waitFor();
  assert.equal(await message.getAttribute('maxlength'), '5000');

  // A rate limit is explained and nothing else changes.
  state.limited = true;
  await main.getByRole('button', {name: 'Send request'}).click();
  await main.getByRole('alert').filter({hasText: 'Too many messages.'}).waitFor();
  state.limited = false;
  state.writes.length = 0;

  await main.getByRole('button', {name: 'Send request'}).click();
  await page.waitForURL(`${origin}/en/support/1`);
  await main.getByRole('heading', {level: 1, name: 'Audio is silent'}).waitFor();
  assert.deepEqual(state.writes, [{path: 'support/tickets', platform: 'web', body: {subject: 'Audio is silent', message: `${PRIVATE}\non the Listening page.`, locale: 'en'}}]);
  const thread = main.getByRole('list', {name: 'Messages'});
  await thread.getByRole('listitem').filter({hasText: 'You'}).getByText(PRIVATE, {exact: false}).waitFor();
  await main.locator('.support-ticket-heading').getByText('Waiting for support', {exact: true}).waitFor();
  await main.getByText('Opened 14 Dec 2026', {exact: false}).or(main.getByText('Opened Dec 14, 2026', {exact: false})).waitFor();
  assert.match(await page.title(), /^EX-1/);

  // Support answers with two files and marks the request solved.
  state.answer(1, 'Thanks! Please update the browser.\nIt is fixed now.', {attachments: 2, close: true});
  await page.reload();
  const answer = thread.getByRole('listitem').filter({hasText: 'Support'});
  await answer.getByText('Thanks! Please update the browser.', {exact: false}).waitFor();
  await answer.getByText('2 attachments — open them in our email to you', {exact: true}).waitFor();
  await main.locator('.support-ticket-heading').getByText('Solved', {exact: true}).waitFor();
  await main.getByText('This request is solved. If you write again, it will reopen.', {exact: true}).waitFor();
  assert.equal(await answer.locator('.support-body').evaluate(element => getComputedStyle(element).whiteSpace), 'pre-wrap');

  const reply = main.getByLabel('Your reply');
  await reply.fill('It still happens in Safari.');
  await main.getByRole('button', {name: 'Send', exact: true}).click();
  await main.getByRole('status').filter({hasText: 'Message sent.'}).waitFor({state: 'attached'});
  assert.equal(await reply.inputValue(), '');
  await thread.getByText('It still happens in Safari.', {exact: true}).waitFor();
  await main.locator('.support-ticket-heading').getByText('Waiting for support', {exact: true}).waitFor();
  assert.equal(await main.getByText('This request is solved.', {exact: false}).count(), 0);
  assert.deepEqual(state.writes.at(-1), {path: 'support/tickets/1/messages', platform: 'web', body: {message: 'It still happens in Safari.'}});

  await main.getByRole('link', {name: '← My requests'}).click();
  await page.waitForURL(`${origin}/en/support`);
  const row = main.getByRole('link', {name: /Audio is silent/});
  await row.getByText('Waiting for support', {exact: true}).waitFor();
  await row.getByText('EX-1', {exact: true}).waitFor();
  assert.equal(await row.getAttribute('href'), '/en/support/1');

  // Russian plural forms, 320 px, dark: no horizontal scrolling.
  const phone = await browser.newPage({viewport: {width: 320, height: 640}, colorScheme: 'dark', timezoneId: 'UTC'});
  await phone.context().addCookies(await page.context().cookies());
  await phone.goto(`${origin}/ru/support/1`);
  await phone.getByText('2 вложения — откройте их в нашем письме', {exact: true}).waitFor();
  for (const path of ['/ru/support/1', '/ru/support', '/uk/support/new']) {
    await phone.goto(origin + path);
    await phone.locator('h1').waitFor();
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `overflow on ${path}`);
  }
  await phone.goto(`${origin}/ru/support`);
  await phone.getByRole('heading', {level: 1, name: ru.Support.title}).waitFor();

  assert.deepEqual(errors, []);
  assert.doesNotMatch(app.output(), new RegExp(PRIVATE));
});

test('the BFF checks support input, a foreign request is not found, setup is not required', {timeout: 180000}, async t => {
  const state = desk(t, {onboarded: false});
  const api = await state.api;
  const {origin} = await startApp(t, api.url);
  // Support needs no terms consent: an account that has not finished setup still reaches its requests.
  const {page, errors} = await signedIn(t, origin, '/support');
  const main = page.getByRole('main');
  await main.getByText('You haven’t contacted support yet.', {exact: true}).waitFor();

  await page.goto(`${origin}/en/support/999`);
  await main.getByRole('heading', {level: 1, name: 'Request not found'}).waitFor();
  await main.getByRole('link', {name: '← My requests'}).waitFor();
  for (const id of ['abc', '0', '01', '12345678901']) assert.equal((await page.goto(`${origin}/en/support/${id}`)).status(), 404, id);

  await page.goto(`${origin}/en/support`);
  const send = (path, method, body) => page.evaluate(async ([path, method, body]) => {
    const response = await fetch(`/api/bff/${path}`, {method, headers: {'Content-Type': 'application/json'}, body: body === undefined ? undefined : JSON.stringify(body)});
    return {status: response.status, body: await response.json()};
  }, [path, method, body]);
  const before = api.calls.length;
  for (const body of [
    {subject: 'Audio', message: 'Hello there', email: 'a@example.test'},
    {subject: 'Two\nlines', message: 'Hello there'},
    {subject: 'Audio', message: 'Hi  '},
    {subject: '   ', message: 'Hello there'},
    {subject: 'Audio', message: 'x'.repeat(5001)},
    {subject: 'x'.repeat(161), message: 'Hello there'},
    {subject: 'Audio', message: 'Hello there', locale: 'de'},
  ]) assert.deepEqual(await send('support/tickets', 'POST', body), {status: 422, body: {error: 'invalid_input'}}, JSON.stringify(body).slice(0, 60));
  assert.deepEqual(await send('support/tickets/1/messages', 'POST', {message: 'Hello', locale: 'en'}), {status: 422, body: {error: 'invalid_input'}});
  assert.deepEqual(await send('support/tickets/1/messages', 'POST', {message: ' '}), {status: 422, body: {error: 'invalid_input'}});
  for (const [path, method] of [['support/tickets/abc', 'GET'], ['support/tickets/1', 'POST'], ['support/tickets', 'DELETE'], ['support/tickets/1/messages', 'GET'], ['support/tickets?page=2', 'GET']]) {
    assert.equal((await send(path, method, method === 'POST' ? {message: 'Hello'} : undefined)).status, 404, `${method} ${path}`);
  }
  assert.equal(api.calls.length, before, 'refused requests never reach the backend');
  assert.deepEqual(await send('support/tickets/1/messages', 'POST', {message: 'Hello'}), {status: 404, body: {error: 'not_found'}});
  assert.deepEqual(state.writes.map(write => write.path), ['support/tickets/1/messages']);

  // Signed out: the pages ask to sign in and come back.
  await page.context().clearCookies();
  await page.goto(`${origin}/en/support/new`);
  await page.waitForURL(/\/en\/login\?next=%2Fsupport%2Fnew/);
  assert.deepEqual(errors, []);
});
