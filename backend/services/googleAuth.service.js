// services/googleAuth.service.js
// Thin wrapper around google-auth's OAuth2Client: authorization URL, code exchange,
// ID-token verification, refresh and revocation. Holds no user state.

import crypto from 'crypto';
import { google } from 'googleapis';
import { getSanitizedKey } from '../utils/env.js';

export const DOCS_SCOPE = 'https://www.googleapis.com/auth/documents';
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

const CALLBACK_PATH = '/api/v1/auth/google/callback';
const REFRESH_TIMEOUT_MS = 10000;

/** In-app destinations a sign-in may return to. Anything else falls back to the default. */
export const REDIRECT_ALLOWLIST = Object.freeze(['/hub', '/research', '/script', '/']);
export const DEFAULT_REDIRECT = '/hub';

export const resolveRedirectTo = (value) => (REDIRECT_ALLOWLIST.includes(value) ? value : DEFAULT_REDIRECT);

export const isGoogleOAuthConfigured = () =>
  Boolean(getSanitizedKey('GOOGLE_CLIENT_ID') && getSanitizedKey('GOOGLE_CLIENT_SECRET'));

export function getRedirectUri() {
  const explicit = getSanitizedKey('GOOGLE_REDIRECT_URI');
  if (explicit) return explicit;
  const external = getSanitizedKey('RENDER_EXTERNAL_URL').replace(/\/$/, '');
  return `${external || `http://localhost:${process.env.PORT || 5000}`}${CALLBACK_PATH}`;
}

/**
 * By default the app sees only the docs it created (drive.file, which the Docs API also
 * accepts), so it can be public without Google's restricted-scope review.
 * GOOGLE_DRIVE_SCOPE=drive opts into the creator's whole Drive.
 */
export const hasLimitedDriveAccess = () => getSanitizedKey('GOOGLE_DRIVE_SCOPE') !== 'drive';

export function requestedScopes() {
  const docsScopes = hasLimitedDriveAccess() ? [DRIVE_FILE_SCOPE] : [DOCS_SCOPE, DRIVE_SCOPE];
  return ['openid', 'email', 'profile', ...docsScopes];
}

/** Google lets people untick individual scopes, so trust only what was granted. */
export function grantsDocsAccess(scopeString) {
  const granted = new Set(String(scopeString || '').split(/\s+/));
  return granted.has(DRIVE_FILE_SCOPE) || (granted.has(DOCS_SCOPE) && granted.has(DRIVE_SCOPE));
}

const defaultClientFactory = () =>
  new google.auth.OAuth2(getSanitizedKey('GOOGLE_CLIENT_ID'), getSanitizedKey('GOOGLE_CLIENT_SECRET'), getRedirectUri());

let clientFactory = defaultClientFactory;

/** Test hook: replace the OAuth2Client. Pass null to restore the real one. */
export function __setOAuthClientFactoryForTests(factory) {
  clientFactory = factory || defaultClientFactory;
}

export function createPkcePair() {
  const codeVerifier = crypto.randomBytes(48).toString('base64url');
  const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
  return { codeVerifier, codeChallenge };
}

export function buildAuthorizationUrl({ state, codeChallenge, connectDocs = false }) {
  return clientFactory().generateAuthUrl({
    access_type: 'offline',
    prompt: connectDocs ? 'select_account consent' : 'consent',
    // Never carry over a wider grant from an earlier sign-in.
    include_granted_scopes: false,
    scope: requestedScopes(),
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });
}

/**
 * Exchanges the authorization code and verifies the ID token.
 * @returns {Promise<{ tokens: object, claims: object }>}
 */
export async function exchangeCodeForIdentity({ code, codeVerifier }) {
  const client = clientFactory();
  const { tokens } = await client.getToken({ code, codeVerifier });
  if (!tokens?.id_token) throw new Error('Google returned no ID token.');
  const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: getSanitizedKey('GOOGLE_CLIENT_ID') });
  return { tokens, claims: ticket.getPayload() || {} };
}

export function isInvalidGrant(err) {
  return err?.response?.data?.error === 'invalid_grant' || /invalid_grant/i.test(String(err?.message || ''));
}

/** Exchanges a refresh token for a fresh access token. */
export async function refreshGoogleTokens(refreshToken) {
  const client = clientFactory();
  client.setCredentials({ refresh_token: refreshToken });
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Google token refresh timed out.')), REFRESH_TIMEOUT_MS);
  });
  try {
    const { credentials } = await Promise.race([client.refreshAccessToken(), timeout]);
    return credentials;
  } finally {
    clearTimeout(timer);
  }
}

/** Best-effort revocation of the whole Google grant. */
export async function revokeGoogleToken(token) {
  await clientFactory().revokeToken(token);
}
