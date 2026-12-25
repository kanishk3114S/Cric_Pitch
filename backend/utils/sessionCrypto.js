// utils/sessionCrypto.js
// Stateless session cryptography: AES-256-GCM "sealed" cookies, no database.
//
// Format:  base64url( IV[12] || ciphertext || authTag[16] )
//
// - The AES key is derived from SESSION_SECRET with HKDF-SHA256.
// - The cookie name is bound in as additional authenticated data, so a sealed OAuth
//   transaction can never be replayed as a session cookie (or the other way round).
// - Every payload carries its own `exp`; the browser's Max-Age is never trusted.

import crypto from 'crypto';
import { getSanitizedKey } from './env.js';
import { AppError } from './AppError.js';

export const SESSION_COOKIE = 'cricpitch_session';
export const OAUTH_TX_COOKIE = 'cricpitch_oauth_tx';

export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
export const OAUTH_TX_TTL_SECONDS = 10 * 60;

const IV_BYTES = 12;
const TAG_BYTES = 16;
const MIN_SECRET_LENGTH = 32;
// Browsers cap a whole cookie (name + value + attributes) at 4096 bytes.
const MAX_SEALED_LENGTH = 3800;

let ephemeralSecret = null;
let cachedKey = { secret: null, key: null };

export const isProductionEnv = () => process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER);

/** True when cookies can be signed: a strong secret, or any non-production environment. */
export function isSessionConfigured() {
  return getSanitizedKey('SESSION_SECRET').length >= MIN_SECRET_LENGTH || !isProductionEnv();
}

function resolveSecret() {
  const secret = getSanitizedKey('SESSION_SECRET');
  if (secret.length >= MIN_SECRET_LENGTH) return secret;

  if (isProductionEnv()) {
    console.error(`❌ SESSION_SECRET is ${secret ? `shorter than ${MIN_SECRET_LENGTH} characters` : 'missing'}. Sign-in is disabled until a strong value is set.`);
    throw new AppError('Sign-in is not configured on this server.', 503, { code: 'AUTH_NOT_CONFIGURED' });
  }

  if (!ephemeralSecret) {
    ephemeralSecret = crypto.randomBytes(32).toString('base64url');
    if (process.env.NODE_ENV !== 'test') {
      console.warn(`⚠️ SESSION_SECRET is missing or shorter than ${MIN_SECRET_LENGTH} characters. Using a temporary development key: everyone is signed out when the server restarts.`);
    }
  }
  return ephemeralSecret;
}

function getKey() {
  const secret = resolveSecret();
  if (cachedKey.secret !== secret) {
    const key = Buffer.from(crypto.hkdfSync('sha256', secret, 'cricpitch-cookie-v1', 'aes-256-gcm', 32));
    cachedKey = { secret, key };
  }
  return cachedKey.key;
}

/**
 * Encrypts and authenticates a JSON payload.
 * @param {object} payload
 * @param {string} purpose - cookie name, bound as additional authenticated data
 */
export function seal(payload, purpose) {
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(purpose));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(payload), 'utf8'), cipher.final()]);
  return Buffer.concat([iv, ciphertext, cipher.getAuthTag()]).toString('base64url');
}

/**
 * Decrypts a sealed value. Returns null when it is missing, malformed, tampered with
 * or sealed for another purpose. Does NOT check expiry (see `isExpired`).
 */
export function unseal(sealed, purpose) {
  if (typeof sealed !== 'string' || !sealed || sealed.length > 4096 || !/^[A-Za-z0-9_-]+$/.test(sealed)) return null;
  const key = getKey();
  try {
    const raw = Buffer.from(sealed, 'base64url');
    if (raw.length <= IV_BYTES + TAG_BYTES) return null;
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, raw.subarray(0, IV_BYTES), { authTagLength: TAG_BYTES });
    decipher.setAAD(Buffer.from(purpose));
    decipher.setAuthTag(raw.subarray(raw.length - TAG_BYTES));
    const plain = Buffer.concat([decipher.update(raw.subarray(IV_BYTES, raw.length - TAG_BYTES)), decipher.final()]);
    const payload = JSON.parse(plain.toString('utf8'));
    return payload && typeof payload === 'object' ? payload : null;
  } catch {
    return null;
  }
}

export const nowSeconds = () => Math.floor(Date.now() / 1000);

export const isExpired = (payload) => !Number.isFinite(payload?.exp) || payload.exp <= nowSeconds();

/**
 * Seals a session, dropping optional display data if the cookie would be too large.
 */
export function sealSession(session) {
  let sealed = seal(session, SESSION_COOKIE);
  if (sealed.length > MAX_SEALED_LENGTH) sealed = seal({ ...session, picture: null }, SESSION_COOKIE);
  if (sealed.length > MAX_SEALED_LENGTH) {
    throw new AppError('The sign-in session is too large to store safely.', 500, { code: 'SESSION_TOO_LARGE' });
  }
  return sealed;
}

/** Constant-time string comparison that does not leak length. */
export function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const digest = (v) => crypto.createHash('sha256').update(v).digest();
  return crypto.timingSafeEqual(digest(a), digest(b));
}

// ── Cookies ────────────────────────────────────────────────────────────────

/** Reads one cookie from the raw header (no cookie-parser dependency needed). */
export function readCookie(req, name) {
  const header = req.headers?.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq !== -1 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

export const isProductionOrHttps = (req) => isProductionEnv() || Boolean(req.secure);

const cookieOptions = (req) => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: isProductionOrHttps(req),
  path: '/',
});

export function setSessionCookie(req, res, session) {
  const remaining = Math.max(0, session.exp - nowSeconds());
  res.cookie(SESSION_COOKIE, sealSession(session), { ...cookieOptions(req), maxAge: Math.min(remaining, SESSION_TTL_SECONDS) * 1000 });
}

export function setOAuthTxCookie(req, res, tx) {
  const payload = { ...tx, exp: nowSeconds() + OAUTH_TX_TTL_SECONDS };
  res.cookie(OAUTH_TX_COOKIE, seal(payload, OAUTH_TX_COOKIE), { ...cookieOptions(req), maxAge: OAUTH_TX_TTL_SECONDS * 1000 });
}

export function readOAuthTx(req) {
  const tx = unseal(readCookie(req, OAUTH_TX_COOKIE), OAUTH_TX_COOKIE);
  return tx && !isExpired(tx) ? tx : null;
}

export const clearSessionCookie = (req, res) => res.clearCookie(SESSION_COOKIE, cookieOptions(req));
export const clearOAuthTxCookie = (req, res) => res.clearCookie(OAUTH_TX_COOKIE, cookieOptions(req));
