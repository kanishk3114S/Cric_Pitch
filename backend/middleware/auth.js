// middleware/auth.js
// Stateless authentication and authorization.
//
// The only session store is the user's own encrypted cookie. `req.user` holds public
// identity (safe to log or serialize); Google tokens are only reachable through
// `req.docsCredentials`, which refuses to print or serialize them.

import util from 'util';
import { AppError } from '../utils/AppError.js';
import { getSanitizedKey } from '../utils/env.js';
import {
  SESSION_COOKIE,
  clearSessionCookie,
  isExpired,
  readCookie,
  setSessionCookie,
  unseal,
} from '../utils/sessionCrypto.js';
import { isInvalidGrant, refreshGoogleTokens } from '../services/googleAuth.service.js';

const REFRESH_SKEW_MS = 2 * 60 * 1000;
// Agent runs can take minutes, so they start with a token that will outlive them.
const GENERATION_REFRESH_SKEW_MS = 10 * 60 * 1000;

/** One user's Google access token, wrapped so it cannot be logged or serialized by accident. */
export class DocsCredentials {
  #accessToken;

  constructor(accessToken) {
    this.#accessToken = accessToken;
  }

  get accessToken() {
    return this.#accessToken;
  }

  toJSON() {
    return '[DocsCredentials redacted]';
  }

  [util.inspect.custom]() {
    return '[DocsCredentials redacted]';
  }
}

/** Role comes from ADMIN_EMAILS on every request, so removing an admin applies at once. */
export function resolveRole(email) {
  const admins = getSanitizedKey('ADMIN_EMAILS').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
  return admins.includes(String(email || '').toLowerCase()) ? 'admin' : 'creator';
}

export const toPublicUser = (session) => ({
  sub: session.sub,
  email: session.email,
  name: session.name,
  picture: session.picture || null,
  role: resolveRole(session.email),
  hasDocsScope: Boolean(session.hasDocsScope),
});

const withoutDocsTokens = (session) => ({ ...session, hasDocsScope: false, accessToken: null, refreshToken: null, expiresAt: 0 });

/**
 * Reads the session cookie, silently refreshing the Google access token when needed.
 * @returns {Promise<{ session: object|null, expired: boolean, docsTemporarilyUnavailable: boolean }>}
 */
export async function loadSession(req, res, { refreshSkewMs = REFRESH_SKEW_MS } = {}) {
  const none = { session: null, expired: false, docsTemporarilyUnavailable: false };
  const cookie = readCookie(req, SESSION_COOKIE);
  if (!cookie) return none;

  let session = unseal(cookie, SESSION_COOKIE);
  if (!session?.sub || isExpired(session)) {
    clearSessionCookie(req, res);
    return { ...none, expired: Boolean(session?.sub) };
  }

  const msLeft = (session.expiresAt || 0) - Date.now();
  if (!session.hasDocsScope || msLeft > refreshSkewMs) return { ...none, session };

  if (!session.refreshToken) {
    if (msLeft > 0) return { ...none, session };
    session = withoutDocsTokens(session);
    setSessionCookie(req, res, session);
    return { ...none, session };
  }

  try {
    const fresh = await refreshGoogleTokens(session.refreshToken);
    session = {
      ...session,
      accessToken: fresh.access_token,
      refreshToken: fresh.refresh_token || session.refreshToken,
      expiresAt: fresh.expiry_date || Date.now() + 55 * 60 * 1000,
    };
    setSessionCookie(req, res, session);
    return { ...none, session };
  } catch (err) {
    if (isInvalidGrant(err)) {
      // Access was revoked or expired at Google: keep the identity, drop the dead tokens.
      session = withoutDocsTokens(session);
      setSessionCookie(req, res, session);
      return { ...none, session };
    }
    // Network trouble: keep the tokens and let the next request try again.
    console.warn(`[AUTH] Google token refresh failed (${err?.code || err?.name || 'unknown'}).`);
    return { session, expired: false, docsTemporarilyUnavailable: msLeft <= 0 };
  }
}

const createRequireAuth = (options) => async (req, res, next) => {
  try {
    const { session, expired, docsTemporarilyUnavailable } = await loadSession(req, res, options);
    if (!session) {
      throw expired
        ? new AppError('Your session has expired. Sign in again to continue.', 401, { code: 'AUTH_EXPIRED' })
        : new AppError('Sign in with Google to use the studio.', 401, { code: 'AUTH_REQUIRED' });
    }
    req.user = toPublicUser(session);
    req.docsCredentials = session.hasDocsScope && session.accessToken && !docsTemporarilyUnavailable
      ? new DocsCredentials(session.accessToken)
      : null;
    req.docsTemporarilyUnavailable = docsTemporarilyUnavailable;
    next();
  } catch (err) {
    next(err);
  }
};

/** 401 AUTH_REQUIRED / AUTH_EXPIRED unless the request carries a valid session cookie. */
export const requireAuth = createRequireAuth();

/** requireAuth for multi-minute agent runs (refreshes the Google token earlier). */
export const requireAuthForGeneration = createRequireAuth({ refreshSkewMs: GENERATION_REFRESH_SKEW_MS });

/** 403 FORBIDDEN unless the signed-in user has one of `roles`. Use after requireAuth. */
export const requireRole = (...roles) => (req, res, next) => {
  if (!req.user) return next(new AppError('Sign in with Google to use the studio.', 401, { code: 'AUTH_REQUIRED' }));
  if (!roles.includes(req.user.role)) {
    return next(new AppError('Your account does not have access to this feature.', 403, { code: 'FORBIDDEN' }));
  }
  next();
};

/** Throws unless this request can act on the signed-in user's own Google Docs. */
export function assertDocsAuthorization(req) {
  if (req.docsCredentials) return;
  if (req.docsTemporarilyUnavailable) {
    throw new AppError('Google could not renew your Docs access just now. Try again in a moment.', 503, { code: 'GOOGLE_AUTH_UNAVAILABLE' });
  }
  throw new AppError('CricPitch needs your permission to work with your Google Docs.', 403, { code: 'GOOGLE_DOCS_AUTH_REQUIRED' });
}

/** Middleware form of assertDocsAuthorization. Use after requireAuth. */
export const requireDocsAuthorization = (req, res, next) => {
  try {
    assertDocsAuthorization(req);
    next();
  } catch (err) {
    next(err);
  }
};
