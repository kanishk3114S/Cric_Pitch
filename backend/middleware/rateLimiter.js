// middleware/rateLimiter.js
// Provides tiered rate limiting: per Google account once signed in, per IP otherwise.
// Protects expensive LLM synthesis, web research, and PDF generation from automated abuse.

import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

const createRateLimiter = ({ windowMs, max, message, actionHint }) => {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true, // Return standard `RateLimit-*` headers
    legacyHeaders: false,  // Disable deprecated `X-RateLimit-*` headers
    // Limiters mounted after requireAuth count per account, so people sharing an IP do
    // not use up each other's allowance and switching IP does not reset it.
    keyGenerator: (req) => (req.user?.sub ? `user:${req.user.sub}` : ipKeyGenerator(req.ip)),
    statusCode: 429,
    handler: (req, res /*, next, options */) => {
      res.status(429).json({
        success: false,
        error: message,
        errorType: 'RATE_LIMITED',
        statusCode: 429,
        retryable: true,
        actionHint: actionHint || 'Please pause and try again in a few moments.',
      });
    },
    // In multi-instance / reverse proxy setups, trust proxy headers if configured
    validate: { xForwardedForHeader: false },
    // Never throttle platform health probes (Render pulls an instance out of rotation
    // when its health check returns 429, which surfaces to visitors as 503).
    skip: (req) => HEALTH_PROBE_PATHS.has(req.originalUrl.split('?')[0]),
  });
};

const HEALTH_PROBE_PATHS = new Set(['/api/v1/health', '/api/v1/ready']);

/**
 * 1. Global API Limiter: General protection across all /api/v1 endpoints
 * Limit: 120 requests per 15 minutes per IP
 */
export const globalLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 120,
  message: 'Too many requests received from your IP address. Please slow down.',
  actionHint: 'Normal API usage limit reached. Please wait a few minutes before continuing.',
});

/**
 * 2. AI Synthesis Limiter: Protects high-cost external LLM & multi-hop research endpoints
 * Limit: 15 generations per 15 minutes per account
 */
export const aiGenerationLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: 'Documentary AI generation rate limit reached for this account.',
  actionHint: 'To prevent resource exhaustion, generations are limited to 15 per 15-minute window. Please wait before generating another script or research dossier.',
});

/**
 * 3. PDF Export Limiter: Protects memory & CPU intensive PDF streaming
 * Limit: 30 PDF downloads per 15 minutes per account
 */
export const pdfExportLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'PDF export rate limit reached for this account.',
  actionHint: 'Please wait a few minutes before downloading additional PDF briefs.',
});

/**
 * 4. Google Docs Confirmation Limiter: protects approve/skip of pending Docs changes
 * Limit: 40 confirmations per 15 minutes per account
 */
export const docsConfirmLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: 'Google Docs confirmation rate limit reached for this account.',
  actionHint: 'Please wait a few minutes before approving or skipping more Google Docs changes.',
});

/**
 * 5. Sign-in Limiter: protects the OAuth redirect, callback and logout
 * Limit: 40 requests per 15 minutes per IP
 */
export const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 40,
  message: 'Too many sign-in attempts from your network.',
  actionHint: 'Please wait a few minutes before signing in again.',
});
