// controllers/auth.controller.js
// Google OAuth 2.0 (Authorization Code + PKCE) with stateless encrypted cookies.

import crypto from 'crypto';
import {
  SESSION_TTL_SECONDS,
  clearOAuthTxCookie,
  clearSessionCookie,
  isSessionConfigured,
  nowSeconds,
  readOAuthTx,
  safeEqual,
  setOAuthTxCookie,
  setSessionCookie,
} from '../utils/sessionCrypto.js';
import { getSanitizedKey } from '../utils/env.js';
import { loadSession, resolveRole, toPublicUser } from '../middleware/auth.js';
import {
  DEFAULT_REDIRECT,
  buildAuthorizationUrl,
  createPkcePair,
  exchangeCodeForIdentity,
  grantsDocsAccess,
  isGoogleOAuthConfigured,
  resolveRedirectTo,
  revokeGoogleToken,
} from '../services/googleAuth.service.js';

/**
 * Redirects to an allowlisted in-app path. In local development the API (:5000) and the
 * Vite app (:5173) share the `localhost` cookie jar but not a port, so FRONTEND_URL is
 * used when it is the same host. In production the redirect stays relative.
 */
function redirectToApp(req, res, path, authError = null) {
  let base = '';
  try {
    const frontend = new URL(getSanitizedKey('FRONTEND_URL'));
    if (frontend.hostname === req.hostname) base = frontend.origin;
  } catch {
    // FRONTEND_URL not set: stay on this origin
  }
  const query = authError ? `?authError=${authError}` : '';
  res.redirect(302, `${base}${resolveRedirectTo(path)}${query}`);
}

// ── GET /api/v1/auth/google ────────────────────────────────────────────────
export function startGoogleSignIn(req, res) {
  const redirectTo = resolveRedirectTo(req.query.redirectTo);

  if (!isGoogleOAuthConfigured() || !isSessionConfigured()) {
    console.error('❌ Sign-in attempted but not configured: check GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and SESSION_SECRET.');
    return redirectToApp(req, res, redirectTo, 'not_configured');
  }

  const state = crypto.randomBytes(32).toString('base64url');
  const { codeVerifier, codeChallenge } = createPkcePair();
  setOAuthTxCookie(req, res, { state, codeVerifier, redirectTo });
  res.redirect(302, buildAuthorizationUrl({ state, codeChallenge, connectDocs: req.query.mode === 'connect-docs' }));
}

// ── GET /api/v1/auth/google/callback ───────────────────────────────────────
export async function handleGoogleCallback(req, res) {
  let redirectTo = DEFAULT_REDIRECT;
  try {
    const tx = readOAuthTx(req);
    clearOAuthTxCookie(req, res);
    if (!tx) return redirectToApp(req, res, redirectTo, 'session_expired');
    redirectTo = resolveRedirectTo(tx.redirectTo);

    // Checked before anything else in the query is believed.
    if (!safeEqual(req.query.state, tx.state)) return redirectToApp(req, res, redirectTo, 'state_mismatch');

    if (req.query.error) {
      return redirectToApp(req, res, redirectTo, req.query.error === 'access_denied' ? 'access_denied' : 'sign_in_failed');
    }
    if (typeof req.query.code !== 'string' || !req.query.code) {
      return redirectToApp(req, res, redirectTo, 'sign_in_failed');
    }

    const { tokens, claims } = await exchangeCodeForIdentity({ code: req.query.code, codeVerifier: tx.codeVerifier });
    if (!claims.sub || !claims.email || claims.email_verified !== true) {
      return redirectToApp(req, res, redirectTo, 'email_unverified');
    }

    const hasDocsScope = Boolean(tokens.access_token) && grantsDocsAccess(tokens.scope);
    const iat = nowSeconds();
    setSessionCookie(req, res, {
      sub: claims.sub,
      email: claims.email,
      name: String(claims.name || claims.email.split('@')[0]).slice(0, 120),
      picture: typeof claims.picture === 'string' && claims.picture.startsWith('https://') ? claims.picture : null,
      role: resolveRole(claims.email),
      hasDocsScope,
      // Without Docs permission the tokens are useless here, so they are not kept.
      accessToken: hasDocsScope ? tokens.access_token : null,
      refreshToken: hasDocsScope ? tokens.refresh_token || null : null,
      expiresAt: hasDocsScope ? tokens.expiry_date || Date.now() + 55 * 60 * 1000 : 0,
      iat,
      exp: iat + SESSION_TTL_SECONDS,
    });
    redirectToApp(req, res, redirectTo);
  } catch (err) {
    // Google's response can hold codes or tokens: log the reason only.
    console.error(`❌ Google sign-in failed [Req: ${req.id}]: ${err?.response?.data?.error || err?.code || err?.name || 'unknown'}`);
    redirectToApp(req, res, redirectTo, 'sign_in_failed');
  }
}

// ── GET /api/v1/auth/me ────────────────────────────────────────────────────
export async function getCurrentUser(req, res, next) {
  try {
    // With no usable SESSION_SECRET nobody can be signed in; say so instead of failing.
    const { session } = isSessionConfigured() ? await loadSession(req, res) : { session: null };
    res.status(200).json({ authenticated: Boolean(session), user: session ? toPublicUser(session) : null });
  } catch (err) {
    next(err);
  }
}

// ── POST /api/v1/auth/logout ───────────────────────────────────────────────
// Body `{ "revoke": true }` also withdraws CricPitch's access at Google.
export async function logout(req, res, next) {
  try {
    if (req.body?.revoke === true && isSessionConfigured()) {
      const { session } = await loadSession(req, res);
      const token = session?.refreshToken || session?.accessToken;
      if (token) {
        revokeGoogleToken(token).catch((err) => console.warn(`[AUTH] Google revocation failed (${err?.code || err?.name || 'unknown'}).`));
      }
    }
    // loadSession may have re-issued the cookie: drop that before clearing.
    res.removeHeader('Set-Cookie');
    clearSessionCookie(req, res);
    clearOAuthTxCookie(req, res);
    res.status(200).json({ success: true, message: 'Signed out.' });
  } catch (err) {
    next(err);
  }
}
