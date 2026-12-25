import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import util from 'node:util';

process.env.NODE_ENV = 'test';
for (const method of ['log', 'info', 'debug']) {
  console[method] = (...args) => process.stderr.write(`${args.map(String).join(' ')}\n`);
}

const { app } = await import('../server.js');
const sessionCrypto = await import('../utils/sessionCrypto.js');
const {
  SESSION_COOKIE, OAUTH_TX_COOKIE, seal, unseal, sealSession, safeEqual, nowSeconds, isExpired, isSessionConfigured, isProductionOrHttps,
} = sessionCrypto;
const googleAuth = await import('../services/googleAuth.service.js');
const { DOCS_SCOPE, DRIVE_SCOPE, DRIVE_FILE_SCOPE, __setOAuthClientFactoryForTests } = googleAuth;
const { DocsCredentials, requireAuth, requireRole, requireDocsAuthorization, loadSession } = await import('../middleware/auth.js');
const { classifyError } = await import('../middleware/errorClassifier.js');
const { authHeaders, makeSession, sessionCookie } = await import('./helpers/authSession.js');

const ENV_KEYS = ['NODE_ENV', 'RENDER', 'SESSION_SECRET', 'ADMIN_EMAILS', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REDIRECT_URI', 'GOOGLE_DRIVE_SCOPE', 'ALLOWED_ORIGINS'];
let savedEnv;
beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  process.env.GOOGLE_CLIENT_ID = 'test-client-id';
  process.env.GOOGLE_CLIENT_SECRET = 'test-client-secret';
  process.env.GOOGLE_REDIRECT_URI = 'http://localhost:5000/api/v1/auth/google/callback';
  delete process.env.GOOGLE_DRIVE_SCOPE;
});
afterEach(() => {
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  __setOAuthClientFactoryForTests(null);
});

/** Set-Cookie values as { name: { value, raw } }. */
const parseSetCookies = (res) => Object.fromEntries(res.headers.getSetCookie().map((raw) => {
  const [pair] = raw.split(';');
  const eq = pair.indexOf('=');
  return [pair.slice(0, eq), { value: pair.slice(eq + 1), raw }];
}));

function fakeResponse() {
  const cookies = [];
  return { cookies, cookie: (name, value, opts) => cookies.push({ name, value, opts }), clearCookie: (name) => cookies.push({ name, cleared: true }) };
}
const runMiddleware = (mw, req, res = fakeResponse()) => new Promise((resolve) => { mw(req, res, (err) => resolve({ err, req, res })); });

describe('Session crypto (AES-256-GCM sealed cookies)', () => {
  it('round-trips a session without exposing any of it', () => {
    const session = makeSession();
    const sealed = sealSession(session);
    assert.deepEqual(unseal(sealed, SESSION_COOKIE), session);
    const raw = Buffer.from(sealed, 'base64url').toString('latin1');
    for (const secret of [session.accessToken, session.refreshToken, session.email]) assert.ok(!raw.includes(secret));
    assert.notEqual(sealSession(session), sealed, 'a fresh IV is used every time');
  });

  it('rejects tampering at every position (IV, ciphertext, tag) and malformed input', () => {
    const sealed = sealSession(makeSession());
    const bytes = Buffer.from(sealed, 'base64url');
    for (const index of [0, 11, 12, Math.floor(bytes.length / 2), bytes.length - 16, bytes.length - 1]) {
      const copy = Buffer.from(bytes);
      copy[index] ^= 1;
      assert.equal(unseal(copy.toString('base64url'), SESSION_COOKIE), null, `byte ${index}`);
    }
    for (const junk of ['', 'abc', 'not base64!', null, undefined, 'A'.repeat(5000), sealed.slice(0, 20)]) {
      assert.equal(unseal(junk, SESSION_COOKIE), null);
    }
  });

  it('binds the cookie purpose, so an OAuth transaction is never a session', () => {
    assert.equal(unseal(seal({ sub: 'x', exp: nowSeconds() + 60 }, OAUTH_TX_COOKIE), SESSION_COOKIE), null);
  });

  it('cannot be opened with a different SESSION_SECRET', () => {
    process.env.SESSION_SECRET = 'a'.repeat(40);
    const sealed = sealSession(makeSession());
    process.env.SESSION_SECRET = 'b'.repeat(40);
    assert.equal(unseal(sealed, SESSION_COOKIE), null);
  });

  it('refuses to sign in production without a 32+ character secret', () => {
    process.env.NODE_ENV = 'production';
    for (const weak of ['', 'too-short']) {
      process.env.SESSION_SECRET = weak;
      assert.equal(isSessionConfigured(), false);
      assert.throws(() => sealSession(makeSession()), (e) => e.code === 'AUTH_NOT_CONFIGURED' && e.statusCode === 503);
    }
    process.env.SESSION_SECRET = 'x'.repeat(32);
    assert.equal(isSessionConfigured(), true);
    assert.ok(sealSession(makeSession()));
  });

  it('treats a missing or past exp as expired, and marks cookies Secure on HTTPS or in production', () => {
    assert.equal(isExpired({ exp: nowSeconds() - 1 }), true);
    assert.equal(isExpired({}), true);
    assert.equal(isExpired({ exp: nowSeconds() + 5 }), false);
    delete process.env.RENDER;
    assert.equal(isProductionOrHttps({ secure: false }), false);
    assert.equal(isProductionOrHttps({ secure: true }), true);
    process.env.NODE_ENV = 'production';
    assert.equal(isProductionOrHttps({ secure: false }), true);
  });

  it('keeps cookies under the browser limit by dropping the picture, then fails clearly', () => {
    const big = makeSession({ accessToken: 'x'.repeat(2200), picture: `https://lh3.googleusercontent.com/${'p'.repeat(600)}` });
    const sealed = sealSession(big);
    assert.ok(sealed.length <= 3800);
    assert.equal(unseal(sealed, SESSION_COOKIE).picture, null);
    assert.throws(() => sealSession(makeSession({ accessToken: 'x'.repeat(4000) })), (e) => e.code === 'SESSION_TOO_LARGE');
  });

  it('compares state in constant time and handles non-strings', () => {
    assert.equal(safeEqual('abc', 'abc'), true);
    assert.equal(safeEqual('abc', 'abcd'), false);
    assert.equal(safeEqual(['abc'], 'abc'), false);
    assert.equal(safeEqual(undefined, undefined), false);
  });
});

describe('OAuth helpers', () => {
  it('creates an RFC 7636 S256 PKCE pair', () => {
    const { codeVerifier, codeChallenge } = googleAuth.createPkcePair();
    assert.match(codeVerifier, /^[A-Za-z0-9_-]{43,128}$/);
    assert.equal(codeChallenge, crypto.createHash('sha256').update(codeVerifier).digest('base64url'));
  });

  it('only redirects to allowlisted in-app paths', () => {
    for (const ok of ['/hub', '/research', '/script', '/']) assert.equal(googleAuth.resolveRedirectTo(ok), ok);
    for (const bad of ['https://evil.example', '//evil.example', '/\\evil.example', '/hub/../x', '/hub?x=1', '/hub#x', 'javascript:alert(1)', '', undefined, ['/hub'], { a: 1 }]) {
      assert.equal(googleAuth.resolveRedirectTo(bad), '/hub', String(bad));
    }
  });

  it('asks only for its own files unless full Drive is switched on', () => {
    assert.deepEqual(googleAuth.requestedScopes(), ['openid', 'email', 'profile', DRIVE_FILE_SCOPE]);
    process.env.GOOGLE_DRIVE_SCOPE = 'drive';
    assert.deepEqual(googleAuth.requestedScopes(), ['openid', 'email', 'profile', DOCS_SCOPE, DRIVE_SCOPE]);
  });

  it('accepts app-only access, or Docs together with full Drive', () => {
    assert.equal(googleAuth.grantsDocsAccess(`openid ${DRIVE_FILE_SCOPE}`), true);
    assert.equal(googleAuth.grantsDocsAccess(`openid ${DOCS_SCOPE} ${DRIVE_SCOPE}`), true);
    assert.equal(googleAuth.grantsDocsAccess(`${DOCS_SCOPE} ${DRIVE_FILE_SCOPE}`), true);
    assert.equal(googleAuth.grantsDocsAccess(`openid ${DOCS_SCOPE}`), false);
    assert.equal(googleAuth.grantsDocsAccess(`openid ${DRIVE_SCOPE}`), false);
    assert.equal(googleAuth.grantsDocsAccess(undefined), false);
  });
});

describe('Auth middleware', () => {
  const reqWith = (cookie, extra = {}) => ({ headers: cookie ? { cookie } : {}, secure: false, ...extra });

  it('requireAuth: 401 AUTH_REQUIRED without a cookie or with a forged one, AUTH_EXPIRED after exp', async () => {
    const missing = await runMiddleware(requireAuth, reqWith());
    assert.equal(missing.err.code, 'AUTH_REQUIRED');
    assert.equal(classifyError(missing.err).statusCode, 401);

    const forged = await runMiddleware(requireAuth, reqWith(`${SESSION_COOKIE}=${'A'.repeat(200)}`));
    assert.equal(forged.err.code, 'AUTH_REQUIRED');
    assert.equal(forged.res.cookies[0].cleared, true);

    const expired = await runMiddleware(requireAuth, reqWith(sessionCookie({ exp: nowSeconds() - 1 })));
    assert.equal(expired.err.code, 'AUTH_EXPIRED');
    assert.equal(classifyError(expired.err).errorType, 'AUTH_EXPIRED');
  });

  it('exposes public identity on req.user and never lets credentials be printed', async () => {
    const { err, req } = await runMiddleware(requireAuth, reqWith(sessionCookie()));
    assert.equal(err, undefined);
    assert.deepEqual(Object.keys(req.user).sort(), ['email', 'hasDocsScope', 'name', 'picture', 'role', 'sub']);
    assert.ok(req.docsCredentials instanceof DocsCredentials);
    assert.equal(req.docsCredentials.accessToken, 'test-access-token-a');
    const printed = JSON.stringify({ c: req.docsCredentials, u: req.user }) + util.inspect(req.docsCredentials) + String(req.docsCredentials);
    assert.ok(!printed.includes('test-access-token-a'));
  });

  it('requireRole follows ADMIN_EMAILS on every request and ignores the role stored in the cookie', async () => {
    const guard = requireRole('admin');
    const asUser = async () => (await runMiddleware(requireAuth, reqWith(sessionCookie({ role: 'admin' })))).req;
    process.env.ADMIN_EMAILS = '';
    const denied = await runMiddleware(guard, await asUser());
    assert.equal(denied.err.code, 'FORBIDDEN');
    assert.equal(classifyError(denied.err).statusCode, 403);
    process.env.ADMIN_EMAILS = 'boss@example.com, Creator.A@Example.com';
    assert.equal((await runMiddleware(guard, await asUser())).err, undefined);
    assert.equal((await runMiddleware(guard, reqWith())).err.code, 'AUTH_REQUIRED');
  });

  it('requireDocsAuthorization: 403 GOOGLE_DOCS_AUTH_REQUIRED with a hint until Docs is granted', async () => {
    const { req } = await runMiddleware(requireAuth, reqWith(sessionCookie({ hasDocsScope: false, accessToken: null, refreshToken: null })));
    const { err } = await runMiddleware(requireDocsAuthorization, req);
    const c = classifyError(err);
    assert.deepEqual([c.statusCode, c.errorType], [403, 'GOOGLE_DOCS_AUTH_REQUIRED']);
    assert.match(c.actionHint, /Grant Docs Access/);
    const granted = await runMiddleware(requireAuth, reqWith(sessionCookie()));
    assert.equal((await runMiddleware(requireDocsAuthorization, granted.req)).err, undefined);
  });

  it('silently refreshes an access token that is about to expire, without extending the session', async () => {
    __setOAuthClientFactoryForTests(() => ({
      setCredentials(c) { this.c = c; },
      async refreshAccessToken() {
        assert.equal(this.c.refresh_token, 'test-refresh-token-a');
        return { credentials: { access_token: 'fresh-token', expiry_date: Date.now() + 3600_000 } };
      },
    }));
    const exp = nowSeconds() + 1000;
    const { req, res } = await runMiddleware(requireAuth, reqWith(sessionCookie({ expiresAt: Date.now() + 60_000, exp })));
    assert.equal(req.docsCredentials.accessToken, 'fresh-token');
    const [cookie] = res.cookies;
    const stored = unseal(cookie.value, SESSION_COOKIE);
    assert.equal(stored.accessToken, 'fresh-token');
    assert.equal(stored.refreshToken, 'test-refresh-token-a', 'refresh token is kept when Google sends none');
    assert.equal(stored.exp, exp);
    assert.ok(cookie.opts.httpOnly && cookie.opts.sameSite === 'lax' && cookie.opts.maxAge <= 1000 * 1000);
  });

  it('drops dead Docs tokens on invalid_grant but keeps the person signed in', async () => {
    __setOAuthClientFactoryForTests(() => ({
      setCredentials() {},
      async refreshAccessToken() { throw Object.assign(new Error('invalid_grant'), { response: { data: { error: 'invalid_grant' } } }); },
    }));
    const { err, req, res } = await runMiddleware(requireAuth, reqWith(sessionCookie({ expiresAt: Date.now() - 1 })));
    assert.equal(err, undefined);
    assert.equal(req.user.hasDocsScope, false);
    assert.equal(req.docsCredentials, null);
    const stored = unseal(res.cookies[0].value, SESSION_COOKIE);
    assert.equal(stored.accessToken, null);
    assert.equal(stored.refreshToken, null);
  });

  it('reports a retryable 503 when Google is unreachable, keeping the tokens', async () => {
    __setOAuthClientFactoryForTests(() => ({ setCredentials() {}, async refreshAccessToken() { throw Object.assign(new Error('x'), { code: 'ENOTFOUND' }); } }));
    const { req, res } = await runMiddleware(requireAuth, reqWith(sessionCookie({ expiresAt: Date.now() - 1 })));
    assert.equal(req.user.hasDocsScope, true);
    assert.equal(res.cookies.length, 0);
    const c = classifyError((await runMiddleware(requireDocsAuthorization, req)).err);
    assert.deepEqual([c.statusCode, c.errorType, c.retryable], [503, 'GOOGLE_AUTH_UNAVAILABLE', true]);
  });

  it('does not contact Google while the token is still fresh', async () => {
    __setOAuthClientFactoryForTests(() => { throw new Error('must not be called'); });
    assert.ok((await loadSession(reqWith(sessionCookie()), fakeResponse())).session);
  });
});

describe('Auth routes over HTTP', () => {
  let server;
  let baseUrl;
  const api = (path, init = {}) => fetch(`${baseUrl}/api/v1${path}`, { redirect: 'manual', ...init });

  before(async () => {
    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => { baseUrl = `http://127.0.0.1:${server.address().port}`; resolve(); });
    });
  });
  after(() => new Promise((resolve) => server.close(resolve)));

  /** Starts a sign-in and returns what the browser would hold. */
  async function begin(query = '') {
    __setOAuthClientFactoryForTests(null);
    const res = await api(`/auth/google${query}`);
    const url = new URL(res.headers.get('location'));
    const tx = parseSetCookies(res)[OAUTH_TX_COOKIE];
    return { res, url, tx, state: url.searchParams.get('state'), cookie: `${OAUTH_TX_COOKIE}=${tx.value}` };
  }

  function mockGoogle({ claims = {}, scope = `openid ${DRIVE_FILE_SCOPE}`, verifyError = null } = {}) {
    const calls = { getToken: [], verify: [] };
    __setOAuthClientFactoryForTests(() => ({
      async getToken(opts) {
        calls.getToken.push(opts);
        return { tokens: { id_token: 'mock-id-token', access_token: 'mock-access', refresh_token: 'mock-refresh', expiry_date: Date.now() + 3600_000, scope } };
      },
      async verifyIdToken(opts) {
        calls.verify.push(opts);
        if (verifyError) throw verifyError;
        return { getPayload: () => ({ sub: '1234567890', email: 'virat@example.com', email_verified: true, name: 'Virat Fan', picture: 'https://lh3.googleusercontent.com/a/x', ...claims }) };
      },
    }));
    return calls;
  }

  /** Runs a whole sign-in against a mocked Google. */
  async function signIn(options, query = '?redirectTo=/research') {
    const { state, cookie, tx } = await begin(query);
    const calls = mockGoogle(options);
    const res = await api(`/auth/google/callback?code=one-time-code&state=${state}`, { headers: { Cookie: cookie } });
    return { res, calls, tx, cookies: parseSetCookies(res) };
  }

  it('GET /auth/google sends state, PKCE and offline scopes, keeping the verifier in an encrypted cookie', async () => {
    const { res, url, tx, state } = await begin('?redirectTo=/script');
    assert.equal(res.status, 302);
    assert.equal(url.origin, 'https://accounts.google.com');
    const q = url.searchParams;
    assert.equal(q.get('code_challenge_method'), 'S256');
    assert.equal(q.get('access_type'), 'offline');
    assert.equal(q.get('prompt'), 'consent');
    assert.equal(q.get('include_granted_scopes'), 'false');
    assert.equal(q.get('redirect_uri'), process.env.GOOGLE_REDIRECT_URI);
    assert.deepEqual(q.get('scope').split(' '), ['openid', 'email', 'profile', DRIVE_FILE_SCOPE]);
    const opened = unseal(tx.value, OAUTH_TX_COOKIE);
    assert.equal(opened.state, state);
    assert.equal(opened.redirectTo, '/script');
    assert.equal(q.get('code_challenge'), crypto.createHash('sha256').update(opened.codeVerifier).digest('base64url'));
    assert.match(tx.raw, /HttpOnly/i);
    assert.match(tx.raw, /SameSite=Lax/i);
    assert.match(tx.raw, /Max-Age=600/i);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  });

  it('connect-docs lets people pick the account, and unsafe redirectTo values fall back to /hub', async () => {
    const { url, tx } = await begin('?mode=connect-docs&redirectTo=https://evil.example');
    assert.equal(url.searchParams.get('prompt'), 'select_account consent');
    assert.equal(unseal(tx.value, OAUTH_TX_COOKIE).redirectTo, '/hub');
  });

  it('completes sign-in: sends the verifier, checks the audience, and stores a sealed session', async () => {
    const { res, calls, tx, cookies } = await signIn();
    assert.equal(res.status, 302);
    assert.equal(res.headers.get('location'), '/research');
    assert.equal(calls.getToken[0].codeVerifier, unseal(tx.value, OAUTH_TX_COOKIE).codeVerifier);
    assert.deepEqual(calls.verify[0], { idToken: 'mock-id-token', audience: 'test-client-id' });
    assert.match(cookies[OAUTH_TX_COOKIE].raw, /Expires=Thu, 01 Jan 1970/);

    const session = cookies[SESSION_COOKIE];
    assert.match(session.raw, /HttpOnly/i);
    assert.match(session.raw, /SameSite=Lax/i);
    assert.match(session.raw, /Path=\//);

    const me = await api('/auth/me', { headers: { Cookie: `${SESSION_COOKIE}=${session.value}` } });
    assert.equal(me.status, 200);
    const text = await me.text();
    assert.deepEqual(JSON.parse(text), {
      authenticated: true,
      user: { sub: '1234567890', email: 'virat@example.com', name: 'Virat Fan', picture: 'https://lh3.googleusercontent.com/a/x', role: 'creator', hasDocsScope: true },
    });
    assert.ok(!/mock-access|mock-refresh|mock-id-token/.test(text));
  });

  it('signs in without Docs access when those scopes were unticked, and keeps no tokens', async () => {
    const { cookies } = await signIn({ scope: 'openid email profile' });
    const session = unseal(cookies[SESSION_COOKIE].value, SESSION_COOKIE);
    assert.equal(session.hasDocsScope, false);
    assert.equal(session.accessToken, null);
    assert.equal(session.refreshToken, null);
  });

  it('requires email_verified === true', async () => {
    for (const email_verified of [false, undefined, 'true']) {
      const { res, cookies } = await signIn({ claims: { email_verified } });
      assert.equal(res.headers.get('location'), '/research?authError=email_unverified');
      assert.equal(cookies[SESSION_COOKIE], undefined);
    }
  });

  it('rejects a bad ID token without leaking the reason', async () => {
    const { res, cookies } = await signIn({ verifyError: new Error('Wrong recipient, payload audience secret-detail') });
    assert.equal(res.headers.get('location'), '/research?authError=sign_in_failed');
    assert.equal(cookies[SESSION_COOKIE], undefined);
  });

  it('rejects a state mismatch or a missing transaction before calling Google', async () => {
    const { cookie } = await begin('?redirectTo=/script');
    const calls = mockGoogle();
    const wrong = await api('/auth/google/callback?code=c&state=wrong', { headers: { Cookie: cookie } });
    assert.equal(wrong.headers.get('location'), '/script?authError=state_mismatch');
    const missing = await api('/auth/google/callback?code=c&state=x');
    assert.equal(missing.headers.get('location'), '/hub?authError=session_expired');
    assert.equal(calls.getToken.length, 0);
  });

  it('maps a declined consent screen to a safe flag and ignores Google-supplied text', async () => {
    const { state, cookie } = await begin();
    const denied = await api(`/auth/google/callback?error=access_denied&error_description=%3Cscript%3E&state=${state}`, { headers: { Cookie: cookie } });
    assert.equal(denied.headers.get('location'), '/hub?authError=access_denied');
    const other = await begin();
    const odd = await api(`/auth/google/callback?error=%0d%0aSet-Cookie:x&state=${other.state}`, { headers: { Cookie: other.cookie } });
    assert.equal(odd.headers.get('location'), '/hub?authError=sign_in_failed');
  });

  it('GET /auth/me returns 200 with user null when signed out', async () => {
    const res = await api('/auth/me');
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { authenticated: false, user: null });
  });

  it('POST /auth/logout clears both cookies, and revokes at Google only when asked', async () => {
    const revoked = [];
    __setOAuthClientFactoryForTests(() => ({ async revokeToken(t) { revoked.push(t); throw new Error('offline'); } }));
    const plain = await api('/auth/logout', { method: 'POST', headers: authHeaders(), body: '{}' });
    assert.equal(plain.status, 200);
    const cleared = parseSetCookies(plain);
    for (const name of [SESSION_COOKIE, OAUTH_TX_COOKIE]) assert.match(cleared[name].raw, /Expires=Thu, 01 Jan 1970/);
    assert.deepEqual(revoked, []);
    const full = await api('/auth/logout', { method: 'POST', headers: authHeaders(), body: '{"revoke":true}' });
    assert.equal(full.status, 200, 'a failed revocation never blocks signing out');
    assert.deepEqual(revoked, ['test-refresh-token-a']);
  });

  it('protects every studio endpoint and leaves the public ones open', async () => {
    const headers = { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
    for (const path of ['/research/generate', '/research/export-pdf', '/scripts/generate', '/agent/confirm-action']) {
      const res = await api(path, { method: 'POST', headers, body: JSON.stringify({ topic: 'Stokes' }) });
      const body = await res.json();
      assert.deepEqual([path, res.status, body.errorType], [path, 401, 'AUTH_REQUIRED']);
    }
    assert.equal((await api('/health')).status, 200);
    const ready = await (await api('/ready')).json();
    assert.equal(ready.checks.googleOAuth, 'configured');
    assert.equal(ready.checks.googleDocsMcp, 'ready');
    assert.ok(!JSON.stringify(ready).includes('test-client'));
  });

  it('asks for Docs permission before starting a Docs run, without spending an agent call', async () => {
    const headers = authHeaders({ hasDocsScope: false, accessToken: null, refreshToken: null });
    for (const path of ['/research/generate', '/scripts/generate']) {
      const res = await api(path, { method: 'POST', headers, body: JSON.stringify({ topic: 'Stokes 135* - save to a new Google Doc' }) });
      assert.deepEqual([res.status, (await res.json()).errorType], [403, 'GOOGLE_DOCS_AUTH_REQUIRED']);
    }
  });

  it('CSRF: writes need the custom header and a trusted Origin or Referer', async () => {
    const { 'X-Requested-With': _omit, ...noHeader } = authHeaders();
    const attempt = async (headers) => {
      const res = await api('/agent/confirm-action', { method: 'POST', headers, body: '{}' });
      return [res.status, (await res.json()).errorType];
    };
    const blocked = [403, 'CSRF_REJECTED'];
    const reached = [400, 'VALIDATION_ERROR'];
    assert.deepEqual(await attempt(noHeader), blocked);
    assert.deepEqual(await attempt({ ...authHeaders(), Origin: 'https://evil.example' }), blocked);
    assert.deepEqual(await attempt({ ...authHeaders(), Origin: 'null' }), blocked);
    assert.deepEqual(await attempt({ ...authHeaders(), Origin: 'https://someone-else.onrender.com' }), blocked);
    assert.deepEqual(await attempt({ ...authHeaders(), Referer: 'https://evil.example/page' }), blocked);
    assert.deepEqual(await attempt(authHeaders()), reached);
    assert.deepEqual(await attempt({ ...authHeaders(), Origin: 'http://localhost:5173' }), reached);
    assert.deepEqual(await attempt({ ...authHeaders(), Origin: baseUrl }), reached);
  });

  it('CORS: credentials only for explicitly trusted origins, never with a wildcard', async () => {
    process.env.ALLOWED_ORIGINS = '*, https://studio.example.com';
    const cors = async (Origin) => {
      const res = await api('/auth/me', { headers: { Origin } });
      return [res.headers.get('access-control-allow-origin'), res.headers.get('access-control-allow-credentials')];
    };
    assert.deepEqual(await cors('http://localhost:5173'), ['http://localhost:5173', 'true']);
    assert.deepEqual(await cors('https://studio.example.com'), ['https://studio.example.com', 'true']);
    assert.deepEqual(await cors('https://someone-else.onrender.com'), ['https://someone-else.onrender.com', null]);
    assert.deepEqual(await cors('https://evil.example'), [null, null]);
    const preflight = await api('/auth/logout', { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'x-requested-with' } });
    assert.match(preflight.headers.get('access-control-allow-headers'), /X-Requested-With/);
    assert.match((await api('/health')).headers.get('content-security-policy'), /img-src[^;]*https:\/\/lh3\.googleusercontent\.com/);
  });

  it('sends people back with a safe flag when the server is not configured', async () => {
    delete process.env.GOOGLE_CLIENT_SECRET;
    const res = await api('/auth/google?redirectTo=/research');
    assert.equal(res.headers.get('location'), '/research?authError=not_configured');
    assert.equal((await (await api('/ready')).json()).checks.googleOAuth, 'missing');
  });
});
