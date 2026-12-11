import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createThermiaClient } from '../src/thermia.js';

const json = (body, init = {}) => new Response(JSON.stringify(body), init);

// Scripted Thermia cloud: login page, credentials, redirect with the code, tokens, API.
function scriptedFetch(log, { badPassword = false } = {}) {
  return async (url, init = {}) => {
    const u = String(url);
    log.push({ url: u, init });
    if (u.includes('/oauth2/v2.0/authorize')) {
      const headers = new Headers();
      headers.append('set-cookie', 'x-ms-cpim-csrf=abc; path=/');
      return new Response('var SETTINGS = {"csrf":"CSRF1","transId":"StateProperties=TX1"};', {
        headers,
      });
    }
    if (u.includes('/SelfAsserted')) {
      return new Response(badPassword ? '{"status":"400"}' : '{"status":"200"}');
    }
    if (u.includes('/CombinedSigninAndSignup/confirmed')) {
      return new Response(null, {
        status: 302,
        headers: { location: 'https://online.thermia.se/login?code=CODE1' },
      });
    }
    if (u.includes('/oauth2/v2.0/token')) {
      return json({ access_token: 'TOKEN', refresh_token: 'REFRESH', expires_on: 4102444800 });
    }
    if (u.endsWith('/api/configuration')) {
      return json({ apiBaseUrl: 'https://api.example.test' });
    }
    if (u.endsWith('/installationsInfo')) {
      return json({ items: [{ id: 1, name: 'House' }] });
    }
    return json({ ok: true });
  };
}

test('the client logs in with PKCE, then lists the installations with the bearer token', async () => {
  const log = [];
  const client = createThermiaClient(
    { email: 'me@example.com', password: 'secret' },
    { fetchImpl: scriptedFetch(log) },
  );
  assert.deepEqual(await client.getInstallations(), [{ id: 1, name: 'House' }]);
  const authorize = log.find((e) => e.url.includes('/authorize'));
  assert.match(authorize.url, /code_challenge_method=S256/);
  const token = log.find((e) => e.url.includes('/token'));
  assert.match(String(token.init.body), /code=CODE1/);
  assert.match(String(token.init.body), /code_verifier=/);
  const api = log.find((e) => e.url.endsWith('/installationsInfo'));
  assert.equal(api.init.headers.Authorization, 'Bearer TOKEN');
});

test('the token is reused across calls (one login)', async () => {
  const log = [];
  const client = createThermiaClient(
    { email: 'a@b.c', password: 'p' },
    { fetchImpl: scriptedFetch(log) },
  );
  await client.getInstallations();
  await client.getStatus(1);
  assert.equal(log.filter((e) => e.url.includes('/authorize')).length, 1);
});

test('a refused password raises an error that does not leak it', async () => {
  const client = createThermiaClient(
    { email: 'a@b.c', password: 'hunter2' },
    { fetchImpl: scriptedFetch([], { badPassword: true }) },
  );
  await assert.rejects(client.getInstallations(), (err) => {
    assert.match(err.message, /refused/);
    assert.ok(!err.message.includes('hunter2'));
    return true;
  });
});

test('missing credentials fail before any request', async () => {
  const log = [];
  const client = createThermiaClient(
    { email: '', password: '' },
    { fetchImpl: scriptedFetch(log) },
  );
  await assert.rejects(client.getInstallations(), /Missing/);
  assert.equal(log.length, 0);
});

test('setRegister posts the register id and value', async () => {
  const log = [];
  const client = createThermiaClient(
    { email: 'a@b.c', password: 'p' },
    { fetchImpl: scriptedFetch(log) },
  );
  await client.setRegister(1, 77, 1);
  const post = log.find((e) => e.init.method === 'POST' && e.url.includes('/Registers'));
  assert.deepEqual(JSON.parse(post.init.body), {
    registerSpecificationId: 77,
    registerValue: 1,
    clientUuid: 'api-client-uuid',
  });
});
