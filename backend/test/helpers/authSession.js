// test/helpers/authSession.js
// Signs in a test user by sealing a real session cookie with the app's own crypto.

import { SESSION_COOKIE, nowSeconds, sealSession } from '../../utils/sessionCrypto.js';

export function makeSession(overrides = {}) {
  const iat = nowSeconds();
  return {
    sub: 'google-user-a',
    email: 'creator.a@example.com',
    name: 'Creator A',
    picture: null,
    role: 'creator',
    hasDocsScope: true,
    accessToken: 'test-access-token-a',
    refreshToken: 'test-refresh-token-a',
    expiresAt: Date.now() + 60 * 60 * 1000,
    iat,
    exp: iat + 3600,
    ...overrides,
  };
}

export const sessionCookie = (overrides) => `${SESSION_COOKIE}=${sealSession(makeSession(overrides))}`;

/** Headers for an authenticated, CSRF-safe JSON request. */
export const authHeaders = (overrides) => ({
  'Content-Type': 'application/json',
  'X-Requested-With': 'XMLHttpRequest',
  Cookie: sessionCookie(overrides),
});
