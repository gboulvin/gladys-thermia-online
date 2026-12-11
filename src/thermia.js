// -----------------------------------------------------------------------------
// Thermia Online cloud client.
//
// Thermia has no public API: this follows the one used by the Thermia Online
// web app (and by the Home Assistant integration's python library). Login goes
// through an Azure AD B2C page with PKCE, then every call carries the bearer
// token. Tokens live in memory only; the password is never logged.
// -----------------------------------------------------------------------------

import { createHash, randomBytes } from 'node:crypto';

const CONFIG_URL = 'https://online.thermia.se/api/configuration';
const AUTH_URL =
  'https://thermialogin.b2clogin.com/thermialogin.onmicrosoft.com/b2c_1a_signuporsigninonline';
const CLIENT_ID = '09ea4903-9e95-45fe-ae1f-e3b7d32fa385';
const REDIRECT_URI = 'https://online.thermia.se/login';
const POLICY = 'B2C_1A_SignUpOrSigninOnline';
const INSTALLATION_PATH = '/api/v1/Registers/Installations/';
const TIMEOUT_MS = 20_000;
// The refresh token may live ~24 h; renew it every 6 h to stay safe.
const REFRESH_TOKEN_TTL_MS = 6 * 3600 * 1000;
// Renew the access token a little before its expiry.
const EXPIRY_MARGIN_MS = 60_000;

// Register groups (the `Groups/{name}` endpoint) and register names.
export const REG_GROUP_HOT_WATER = 'REG_GROUP_HOT_WATER';
export const REG_HOT_WATER_BOOST = 'REG_HOT_WATER_BOOST';
export const REG_HOT_WATER_STATUS = 'REG_HOT_WATER_STATUS';

export class ThermiaError extends Error {}

const base64Url = (buffer) => buffer.toString('base64url');

/** Minimal cookie jar: name -> value, fed by `Set-Cookie` headers. */
function collectCookies(jar, response) {
  for (const line of response.headers.getSetCookie?.() ?? []) {
    const [pair] = line.split(';');
    const index = pair.indexOf('=');
    if (index > 0) {
      jar.set(pair.slice(0, index).trim(), pair.slice(index + 1).trim());
    }
  }
}

const cookieHeader = (jar) =>
  [...jar.entries()].map(([name, value]) => `${name}=${value}`).join('; ');

/**
 * Create a client.
 * @param {{ email: string, password: string }} credentials
 * @param {{ fetchImpl?: typeof fetch, now?: () => number }} [options] injected by the tests
 */
export function createThermiaClient(
  { email, password },
  { fetchImpl = fetch, now = Date.now } = {},
) {
  let apiBaseUrl = null;
  let accessToken = null;
  let accessExpiresAt = 0;
  let refreshToken = null;
  let refreshExpiresAt = 0;

  const http = (url, init = {}) =>
    fetchImpl(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });

  async function requestToken(params) {
    const response = await http(`${AUTH_URL}/oauth2/v2.0/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        redirect_uri: REDIRECT_URI,
        scope: CLIENT_ID,
        ...params,
      }),
    });
    if (!response.ok) {
      return null;
    }
    const body = await response.json();
    accessToken = body.access_token;
    // `expires_on` is a Unix timestamp in seconds.
    accessExpiresAt = Number(body.expires_on) * 1000;
    refreshToken = body.refresh_token ?? null;
    refreshExpiresAt = now() + REFRESH_TOKEN_TTL_MS;
    return body;
  }

  async function login() {
    if (!email || !password) {
      throw new ThermiaError('Missing Thermia Online e-mail or password');
    }
    const verifier = base64Url(randomBytes(32));
    const challenge = base64Url(createHash('sha256').update(verifier).digest());
    const jar = new Map();

    const authorize = await http(
      `${AUTH_URL}/oauth2/v2.0/authorize?${new URLSearchParams({
        client_id: CLIENT_ID,
        scope: CLIENT_ID,
        redirect_uri: REDIRECT_URI,
        response_type: 'code',
        code_challenge: challenge,
        code_challenge_method: 'S256',
      })}`,
    );
    if (!authorize.ok) {
      throw new ThermiaError(`Thermia login page unavailable (HTTP ${authorize.status})`);
    }
    collectCookies(jar, authorize);
    const html = await authorize.text();
    const transId = html.match(/"transId"\s*:\s*"StateProperties=([^"]+)"/)?.[1];
    const csrf = html.match(/"csrf"\s*:\s*"([^"]+)"/)?.[1];
    if (!transId || !csrf) {
      throw new ThermiaError('Unexpected Thermia login page');
    }
    const tx = `StateProperties=${transId}`;

    const asserted = await http(
      `${AUTH_URL}/SelfAsserted?${new URLSearchParams({ tx, p: POLICY })}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Csrf-Token': csrf,
          Cookie: cookieHeader(jar),
        },
        body: new URLSearchParams({
          request_type: 'RESPONSE',
          signInName: email,
          password,
        }),
      },
    );
    const assertedBody = await asserted.text();
    if (!asserted.ok || assertedBody.includes('"status":"400"')) {
      throw new ThermiaError('Thermia Online refused the e-mail or password');
    }
    collectCookies(jar, asserted);

    const confirmed = await http(
      `${AUTH_URL}/api/CombinedSigninAndSignup/confirmed?${new URLSearchParams({
        csrf_token: csrf,
        tx,
        p: POLICY,
      })}`,
      { redirect: 'manual', headers: { Cookie: cookieHeader(jar) } },
    );
    const code = (confirmed.headers.get('location') ?? '').match(/[?&#]code=([^&]+)/)?.[1];
    if (!code) {
      throw new ThermiaError('Thermia login did not return an authorization code');
    }

    const body = await requestToken({
      code: decodeURIComponent(code),
      code_verifier: verifier,
      grant_type: 'authorization_code',
    });
    if (!body) {
      throw new ThermiaError('Thermia token request refused');
    }
  }

  async function ensureToken() {
    if (accessToken && accessExpiresAt - EXPIRY_MARGIN_MS > now()) {
      return;
    }
    if (refreshToken && refreshExpiresAt > now()) {
      const body = await requestToken({ refresh_token: refreshToken, grant_type: 'refresh_token' });
      if (body) {
        return;
      }
      refreshToken = null;
    }
    await login();
  }

  async function ensureBaseUrl() {
    if (!apiBaseUrl) {
      const response = await http(CONFIG_URL);
      if (!response.ok) {
        throw new ThermiaError(`Thermia configuration unavailable (HTTP ${response.status})`);
      }
      apiBaseUrl = (await response.json()).apiBaseUrl;
    }
    return apiBaseUrl;
  }

  async function request(method, path, body) {
    await ensureToken();
    const response = await http(`${await ensureBaseUrl()}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        'cache-control': 'no-cache',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      throw new ThermiaError(`Thermia API ${method} ${path} failed (HTTP ${response.status})`);
    }
    return response.json().catch(() => null);
  }

  const installation = (id) => `${INSTALLATION_PATH}${encodeURIComponent(id)}`;

  return {
    /** Every installation (heat pump) of the account: `[{ id, name, ... }]`. */
    async getInstallations() {
      const body = await request('GET', '/api/v1/installationsInfo');
      return body?.items ?? [];
    },
    /** Live status: temperatures, heating effect, hot water... */
    getStatus: (id) =>
      request('GET', `/api/v1/installationstatus/${encodeURIComponent(id)}/status`),
    /** Info: name, `isOnline`, `lastOnline`... */
    getInfo: (id) => request('GET', `/api/v1/installations/${encodeURIComponent(id)}`),
    /** Alarms and events; `[{ isActiveAlarm, eventTitle }]`. */
    async getAlarms(id) {
      const body = await request(
        'GET',
        `/api/v1/installation/${encodeURIComponent(id)}/events?onlyActiveAlarms=false`,
      );
      return Array.isArray(body) ? body : (body?.items ?? []);
    },
    /** Registers of a group: `[{ registerId, registerName, registerValue, ... }]`. */
    async getRegisterGroup(id, group) {
      const body = await request('GET', `${installation(id)}/Groups/${group}`);
      return Array.isArray(body) ? body : [];
    },
    /** Write one register. */
    setRegister: (id, registerId, value) =>
      request('POST', `${installation(id)}/Registers`, {
        registerSpecificationId: registerId,
        registerValue: value,
        clientUuid: 'api-client-uuid',
      }),
  };
}
