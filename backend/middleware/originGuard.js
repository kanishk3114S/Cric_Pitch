// middleware/originGuard.js
// One source of truth for which browser origins are trusted, shared by CORS and CSRF.

import { AppError } from '../utils/AppError.js';

const DEV_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  'http://localhost:3000',
  'http://localhost:5000',
  'http://127.0.0.1:5000',
];

// Platform hostnames anyone can register. They may read public responses, but are never
// trusted with cookies: only the origins below and the request's own host are.
const PUBLIC_PATTERNS = [
  /^https:\/\/[a-zA-Z0-9-]+\.onrender\.com$/,
  /^https:\/\/[a-zA-Z0-9-]+\.vercel\.app$/,
];

const trim = (origin) => origin.trim().replace(/\/$/, '');

function configuredOrigins() {
  return [process.env.RENDER_EXTERNAL_URL, process.env.FRONTEND_URL, ...(process.env.ALLOWED_ORIGINS || '').split(',')]
    .filter(Boolean)
    .map(trim)
    .filter((o) => o && o !== '*');
}

/** Same host as the request, or explicitly listed in the environment. */
export function isTrustedOrigin(req, origin) {
  try {
    if (new URL(origin).host === req.headers.host) return true;
  } catch {
    return false;
  }
  return configuredOrigins().includes(origin) || DEV_ORIGINS.includes(origin);
}

export const corsOptionsDelegate = (req, callback) => {
  const origin = req.headers.origin;
  const trusted = Boolean(origin) && isTrustedOrigin(req, origin);
  // Requests with no Origin (health checks, curl) are not subject to CORS.
  const allowed = !origin || trusted || PUBLIC_PATTERNS.some((p) => p.test(origin));

  if (!allowed) {
    console.warn(`[CORS] Rejected unauthorized origin: "${origin}" for ${req.method} ${req.path}`);
  }

  callback(null, {
    origin: allowed,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Request-ID', 'X-Requested-With', 'Accept'],
    credentials: trusted,
    maxAge: 86400,
  });
};

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function originOf(value) {
  try {
    return new URL(value).origin;
  } catch {
    return 'null';
  }
}

/**
 * CSRF defence for cookie-authenticated writes. On top of SameSite=Lax cookies it needs:
 *  1. `X-Requested-With: XMLHttpRequest`, which a cross-site form cannot send and which
 *     forces a CORS preflight for cross-site scripts.
 *  2. A trusted Origin (or Referer), whenever the browser sends one.
 */
export const csrfGuard = (req, res, next) => {
  if (SAFE_METHODS.has(req.method)) return next();

  const { origin, referer } = req.headers;
  const source = origin || (referer ? originOf(referer) : null);
  const headerOk = req.headers['x-requested-with'] === 'XMLHttpRequest';
  const originOk = !source || isTrustedOrigin(req, source);

  if (headerOk && originOk) return next();
  next(new AppError('This request was blocked because it did not come from the CricPitch app.', 403, { code: 'CSRF_REJECTED' }));
};
