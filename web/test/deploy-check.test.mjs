import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {problem, startApp, startMock} from './harness.mjs';

// deployment/check-web.sh against this production build with the production host settings: the same check
// deploy.sh runs on the candidate before switching. It never reaches the backend.
const check = (origin, buildId) => spawnSync('bash', [new URL('../../deployment/check-web.sh', import.meta.url).pathname, origin, buildId], {encoding: 'utf8'});
const production = {SITE_ORIGIN: 'https://exams.gonative.world', EXAMS_WEB_ORIGIN: 'https://exams.gonative.world', EXAMS_LANDING_HOSTS: 'ielts.gonative.world=ielts,ielts.mnemonicwords.app=ielts', EXAMS_LANDING_ORIGIN: 'https://ielts.gonative.world'};

test('Release check passes on this build and refuses a wrong build or origin', {timeout: 120000}, async t => {
  const calls = [];
  const api = await startMock(t, ({path}) => { calls.push(path); return problem(503, 'unavailable'); });
  const buildId = readFileSync(new URL('../.next/BUILD_ID', import.meta.url), 'utf8').trim();
  const {origin} = await startApp(t, api.url, production);

  const ok = check(origin, buildId);
  assert.equal(ok.status, 0, ok.stderr);
  assert.deepEqual(calls, [], 'the check does not call the backend');

  const stale = check(origin, 'previous-build');
  assert.notEqual(stale.status, 0);
  assert.match(stale.stderr, /not the expected build/);

  const misconfigured = await startApp(t, api.url, {...production, EXAMS_WEB_ORIGIN: 'https://exams.example.test'});
  const wrong = check(misconfigured.origin, buildId);
  assert.notEqual(wrong.status, 0, 'a wrong EXAMS_WEB_ORIGIN is caught');
  // The host allowlist now rejects a mismatched app before rendering sign-in.
  assert.match(wrong.stderr, /Not 200: \/en\/login/);
});

test('Legacy navigation, email links and SSO keep proofs on the issuing host', async t => {
  const api = await startMock(t, () => problem(503, 'unavailable'));
  const {origin} = await startApp(t, api.url, {...production, PRODUCT_SSO_KEY: 'a'.repeat(32)});
  const {request} = await import('node:http');
  const get = (host, path, method = 'GET', headers = {}) => new Promise((resolve, reject) => {
    request(origin + path, {method, headers: {host, 'x-forwarded-proto': 'https', ...headers}}, response => {
      response.resume();
      resolve({status: response.statusCode, location: response.headers.location, headers: response.headers});
    }).on('error', reject).end();
  });
  const old = 'exams.mnemonicwords.app';
  const site = 'https://exams.gonative.world';
  const next = '/uk/ielts/writing/0b7f3a52-6a4e-4f7e-9d43-2f1f3b0a9c11';
  const sso = '/api/product-sso/start?source=grammar_practice&to=' + encodeURIComponent(next);
  const marker = 'token=synthetic&state=unused&code=unused';
  for (const method of ['GET', 'HEAD']) {
    const r = await get(old, next + '?utm_campaign=preview&' + marker, method);
    assert.equal(r.status, 307);
    assert.equal(r.location, site + next + '?utm_campaign=preview');
    assert.match(r.headers['cache-control'], /no-store/);
    const landing = await get('ielts.mnemonicwords.app', '/en/guide/reading?' + marker, method);
    assert.equal(landing.location, 'https://ielts.gonative.world/en/guide/reading');
  }
  assert.equal((await get(old, '/ru/login', 'GET', {cookie: '__Host-exams=fake'})).location, undefined);
  for (const path of ['/en/activate', '/uk/reset-password']) {
    assert.equal((await get(old, path + '?' + marker)).status, 200);
  }
  const reset = await get(old, '/reset-password?token=synthetic');
  assert.equal(new URL(reset.location, 'https://' + old).href, 'https://' + old + '/en/reset-password?token=synthetic');
  assert.equal((await get(old, sso + '&' + marker)).location, site + sso);
  assert.equal((await get(old, '/api/product-sso/start?source=gonative&to=https://example.com')).status, 400);
  assert.equal((await get(old, '/api/product-sso/callback?state=' + 'a'.repeat(43) + '&code=unused')).status, 400);
  const start = await get('exams.gonative.world', sso);
  assert.equal(new URL(start.location).origin, 'https://grammar.gonative.world');
  assert.match(start.headers['set-cookie'][0], /^__Host-product-sso-/);
  assert.equal((await get('ielts.mnemonicwords.app', '/ru/login', 'POST')).status, 405);
  assert.equal((await get('other.example', '/api/bff/catalog')).status, 404);
  assert.deepEqual(api.calls, []);
});
