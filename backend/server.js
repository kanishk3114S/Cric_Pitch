// server.js — Production-hardened entry point for CricScript AI backend.
// Implements strict CORS, Helmet security headers, tiered rate limiting,
// request ID tracing, structured logging, input validation, and graceful shutdown.

import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Locally, .env files win over stale shell variables. On Render (which sets RENDER=true),
// platform-provided values such as PORT must never be overridden by a .env file, or the
// service binds to the wrong port and Render's proxy answers every request with 502/503.
const overrideEnv = !process.env.RENDER;
dotenv.config({ path: path.resolve(__dirname, '../.env'), override: overrideEnv });
dotenv.config({ path: path.resolve(__dirname, '.env'), override: overrideEnv });

const sanitizedGeminiKey = getSanitizedKey('GEMINI_API_KEY') || getSanitizedKey('GEMINI_API_KEY_RESEARCH');
if (sanitizedGeminiKey) {
  process.env.GEMINI_API_KEY = sanitizedGeminiKey;
  process.env.GEMINI_API_KEY_RESEARCH = sanitizedGeminiKey;
  process.env.GOOGLE_API_KEY = sanitizedGeminiKey;
}

const sanitizedTavilyKey = getSanitizedKey('TAVILY_API_KEY');
if (sanitizedTavilyKey) {
  process.env.TAVILY_API_KEY = sanitizedTavilyKey;
}

import express from 'express';
import helmet from 'helmet';
import cors from 'cors';

import researchRoutes from './routes/research.routes.js';
import scriptRoutes from './routes/script.routes.js';
import agentRoutes from './routes/agent.routes.js';
import authRoutes from './routes/auth.routes.js';
import { getGoogleDocsStatus, closeMcpClient } from './mcp/mcpClient.js';
import { errorHandler } from './middleware/errorHandler.js';
import { globalLimiter } from './middleware/rateLimiter.js';
import { requestLogger } from './middleware/requestLogger.js';
import { corsOptionsDelegate, csrfGuard } from './middleware/originGuard.js';
import { getSanitizedKey } from './utils/env.js';
import { isSessionConfigured } from './utils/sessionCrypto.js';
import { isGoogleOAuthConfigured, getRedirectUri } from './services/googleAuth.service.js';

const app = express();
const PORT = process.env.PORT || 5000;
const HOST = '0.0.0.0';

// In multi-instance or cloud reverse proxy deployments (Render, Vercel, Cloudflare),
// trust the first hop proxy so req.ip and rate-limit counters accurately reflect client IP.
app.set('trust proxy', 1);

// Disable 'X-Powered-By: Express' to avoid technology fingerprinting
app.disable('x-powered-by');

// ── 1. Security Headers (Helmet) ───────────────────────────────────────────
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        // Google avatars come from lh3.googleusercontent.com; dossier stills from any https host.
        imgSrc: ["'self'", 'data:', 'https://lh3.googleusercontent.com', 'https:', 'blob:'],
        mediaSrc: ["'self'", 'https://d8j0ntlcm91z4.cloudfront.net', 'data:'],
        connectSrc: ["'self'", 'http://localhost:5000', 'http://127.0.0.1:5000', 'https:'],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// ── 2. Strict CORS Configuration ───────────────────────────────────────────
// Cookies are only accepted from this host and explicitly configured origins
// (see middleware/originGuard.js).
app.use(cors(corsOptionsDelegate));

if (process.env.NODE_ENV !== 'test') {
  app.use((req, res, next) => {
    console.log(`🔥 [BACKEND HIT] ${new Date().toISOString()} | ${req.method} ${req.path}`);
    next();
  });
}

// ── 3. Observability & Request ID Tracing ──────────────────────────────────
app.use(requestLogger);

// ── CSRF: cookie-authenticated writes must come from our own app ──────────
app.use('/api/v1', csrfGuard);

// ── 4. Payload Size Limits & JSON Parsing ──────────────────────────────────
// Strictly caps request size to prevent memory-exhaustion and large payload DoS
app.use(express.json({ limit: '150kb' }));
app.use(express.urlencoded({ extended: false, limit: '50kb' }));

// ── 5. Liveness and Readiness Health Checks ────────────────────────────────
// Registered BEFORE the rate limiter: Render probes the health check path every few
// seconds, and a rate-limited (429) health check makes Render mark the instance
// unhealthy and stop routing traffic to it (visitors then see 503).
/**
 * Liveness probe for Render / Docker orchestration: verifies process is alive.
 */
app.get('/api/v1/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    uptime: +process.uptime().toFixed(2),
    timestamp: new Date().toISOString(),
    service: 'cricscript-ai-backend',
  });
});

/**
 * Readiness probe: checks if essential upstream API keys are present.
 * Does NOT expose secret values.
 */
app.get('/api/v1/ready', (req, res) => {
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY_RESEARCH);
  const tavilyConfigured = Boolean(process.env.TAVILY_API_KEY);
  const pineconeConfigured = Boolean(process.env.PINECONE_API_KEY);

  const isReady = geminiConfigured; // Tavily & Pinecone have built-in graceful fallbacks

  res.status(isReady ? 200 : 503).json({
    status: isReady ? 'ready' : 'degraded',
    checks: {
      geminiLlm: geminiConfigured ? 'configured' : 'missing',
      tavilySearch: tavilyConfigured ? 'configured' : 'missing_or_optional',
      pineconeIndex: pineconeConfigured ? 'configured' : 'local_archive_fallback',
      googleOAuth: isGoogleOAuthConfigured() && isSessionConfigured() ? 'configured' : 'missing',
      googleDocsMcp: getGoogleDocsStatus(),
    },
    stateless: true,
  });
});

// ── 6. Global API Rate Limiting ────────────────────────────────────────────
// Apply 120 req/15min general guardrail to all other /api/v1 routes
app.use('/api/v1', globalLimiter);

// ── 7. Business Logic Routes ───────────────────────────────────────────────
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/research', researchRoutes);
app.use('/api/v1/scripts', scriptRoutes);
app.use('/api/v1/agent', agentRoutes);

// ── 8. Unknown API Route 404 Handler ───────────────────────────────────────
// Catches all unmatched /api and /api/* requests and returns structured JSON (never index.html)
app.all(['/api', '/api/*'], (req, res) => {
  res.status(404).json({
    success: false,
    error: `API route not found: ${req.method} ${req.path}`,
    errorType: 'NOT_FOUND',
    statusCode: 404,
    retryable: false,
    actionHint: 'Please verify the API endpoint path. Supported routes: /api/v1/research/generate, /api/v1/research/export-pdf, /api/v1/scripts/generate, /api/v1/agent/confirm-action, /api/v1/auth/google, /api/v1/auth/me, /api/v1/auth/logout.',
  });
});

// ── 9. Static Frontend Serving & Client-Side SPA Routing ───────────────────
// Enables unified full-stack single-service deployment on Render (Zero CORS, single domain)
const frontendDistPath = path.resolve(__dirname, '..', 'frontend', 'dist');

if (fs.existsSync(frontendDistPath)) {
  if (process.env.NODE_ENV !== 'test') {
    console.log(`📦 Unified deployment active: serving compiled frontend from ${frontendDistPath}`);
  }

  // Serve static assets with caching headers
  app.use(express.static(frontendDistPath, {
    maxAge: '7d',
    index: 'index.html',
  }));

  // Client-side SPA routing: all non-API and non-asset GET requests serve index.html
  app.get('*', (req, res) => {
    // Missing assets (files with extensions or under /assets/) should return 404, not index.html
    if (req.path.startsWith('/assets/') || path.extname(req.path)) {
      return res.status(404).type('text/plain').send('Asset not found');
    }
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  });
} else {
  // Graceful fallback for root / when running in standalone API mode without compiled frontend
  app.get('/', (req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'cricscript-ai-backend',
      message: 'CricScript AI backend is active. API mounted at /api/v1.',
      healthCheck: '/api/v1/health',
      readyCheck: '/api/v1/ready',
      version: '1.0.0',
    });
  });
}

// ── 10. Global Error Handler ───────────────────────────────────────────────
app.use(errorHandler);

// ── 10. Server Startup & Graceful Shutdown ─────────────────────────────────
export { app };

let server;

if (process.env.NODE_ENV !== 'test') {
  server = app.listen(PORT, HOST, () => {
    console.log(`✅ CricScript backend running on http://${HOST}:${PORT}`);
    console.log(`GEMINI_API_KEY loaded: ${sanitizedGeminiKey ? 'YES' : 'NO'}`);
    console.log(`TAVILY_API_KEY loaded: ${sanitizedTavilyKey ? 'YES' : 'NO'}`);
    console.log(`Google Docs MCP: ${getGoogleDocsStatus()}`);
    console.log(`Google sign-in: ${isGoogleOAuthConfigured() ? `configured (redirect URI ${getRedirectUri()})` : 'missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET'}`);
    if (!isSessionConfigured()) {
      console.error('❌ SESSION_SECRET is missing or shorter than 32 characters. Nobody can sign in until it is set.');
    }
    console.log(`🔒 Security posture: Helmet CSP active, strict CORS, tiered rate limiting, stateless mode`);
  });
}

// Graceful shutdown handling for Render container restarts and SIGTERM signals
const handleShutdown = (signal) => {
  console.log(`\n🛑 Received ${signal}. Starting graceful shutdown...`);
  // Close the Google Docs MCP transport (terminates the spawned MCP server process)
  closeMcpClient()
    .catch((err) => console.warn('⚠️ MCP client close failed:', err?.message || err))
    .finally(() => {
      if (server) {
        server.close(() => {
          console.log('✅ HTTP server closed. Process terminating cleanly.');
          process.exit(0);
        });
      } else {
        process.exit(0);
      }
    });

  // Force close after 10 seconds if connections refuse to terminate
  setTimeout(() => {
    console.error('⚠️ Could not close connections in time, forcefully shutting down');
    process.exit(1);
  }, 10000).unref();
};

if (process.env.NODE_ENV !== 'test') {
  process.on('SIGTERM', () => handleShutdown('SIGTERM'));
  process.on('SIGINT', () => handleShutdown('SIGINT'));
}

process.on('unhandledRejection', (reason, promise) => {
  console.error('❌ Unhandled Promise Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('❌ Uncaught Exception:', error);
  handleShutdown('uncaughtException');
});
