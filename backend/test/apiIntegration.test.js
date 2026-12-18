import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.NODE_ENV = 'test';
const { app } = await import('../server.js');

describe('Full-Stack API Integration & Security Suite', () => {
  let server;
  let baseUrl;

  before(async () => {
    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('GET /api/v1/health returns 200 with service metadata', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.strictEqual(res.status, 200);

    const body = await res.json();
    assert.strictEqual(body.status, 'ok');
    assert.strictEqual(body.service, 'cricscript-ai-backend');
    assert.ok(typeof body.uptime === 'number');
    assert.ok(body.timestamp);
  });

  it('never rate-limits health probes (Render pulls a 429-ing instance out of rotation → 503)', async () => {
    // Render probes every few seconds; well past the 120 req / 15 min global limit.
    for (let i = 0; i < 150; i++) {
      const res = await fetch(`${baseUrl}/api/v1/health`);
      assert.strictEqual(res.status, 200, `health probe #${i + 1} returned ${res.status}`);
      await res.arrayBuffer();
    }
    const ready = await fetch(`${baseUrl}/api/v1/ready`);
    assert.notStrictEqual(ready.status, 429);
    await ready.arrayBuffer();
  });

  it('GET /api/v1/ready returns structured readiness checks', async () => {
    const res = await fetch(`${baseUrl}/api/v1/ready`);
    assert.ok(res.status === 200 || res.status === 503);

    const body = await res.json();
    assert.ok(body.status === 'ready' || body.status === 'degraded');
    assert.ok(body.checks);
    assert.strictEqual(body.stateless, true);
  });

  it('enforces Helmet security headers on API responses', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`);

    assert.strictEqual(res.headers.get('x-content-type-options'), 'nosniff');
    assert.strictEqual(res.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.ok(res.headers.get('content-security-policy'), 'CSP header must be present');
    assert.strictEqual(res.headers.get('x-powered-by'), null, 'X-Powered-By must be disabled');
  });

  it('attaches and traces X-Request-ID across the request lifecycle', async () => {
    const customRequestId = 'test-trace-id-12345678';
    const res = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { 'X-Request-ID': customRequestId },
    });

    assert.strictEqual(res.headers.get('x-request-id'), customRequestId);
  });

  it('handles CORS allowed development origin correctly', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });

    assert.strictEqual(res.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  });

  it('handles CORS precompiled wildcard domain correctly (*.onrender.com)', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { Origin: 'https://cricscript-studio.onrender.com' },
    });

    assert.strictEqual(res.headers.get('access-control-allow-origin'), 'https://cricscript-studio.onrender.com');
  });

  it('rejects unauthorized foreign origin under CORS policy', async () => {
    const res = await fetch(`${baseUrl}/api/v1/health`, {
      headers: { Origin: 'https://unauthorized-attacker.example.com' },
    });

    assert.strictEqual(res.headers.get('access-control-allow-origin'), null);
  });

  it('returns structured 404 JSON on unmatched API routes', async () => {
    const res = await fetch(`${baseUrl}/api/v1/nonexistent-endpoint`);
    assert.strictEqual(res.status, 404);

    const body = await res.json();
    assert.strictEqual(body.success, false);
    assert.strictEqual(body.errorType, 'NOT_FOUND');
    assert.ok(body.actionHint);
  });

  it('POST /api/v1/research/generate validates missing topic with 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/research/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    assert.strictEqual(res.status, 400);
    const body = await res.json();
    assert.strictEqual(body.success, false);
    assert.strictEqual(body.errorType, 'VALIDATION_ERROR');
  });

  it('POST /api/v1/scripts/generate validates missing topic with 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/scripts/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ keyPoints: ['Only points, no topic'] }),
    });

    assert.strictEqual(res.status, 400);
    const body = await res.json();
    assert.strictEqual(body.success, false);
    assert.strictEqual(body.errorType, 'VALIDATION_ERROR');
  });

  it('POST /api/v1/research/export-pdf rejects missing dossier with 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/research/export-pdf`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });

    assert.strictEqual(res.status, 400);
    const body = await res.json();
    assert.strictEqual(body.success, false);
    assert.strictEqual(body.errorType, 'VALIDATION_ERROR');
  });

  it('blocks prototype pollution payloads on API endpoints with 400', async () => {
    const res = await fetch(`${baseUrl}/api/v1/research/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"topic":"Cricket 2024","__proto__":{"isAdmin":true}}',
    });

    assert.strictEqual(res.status, 400);
    const body = await res.json();
    assert.strictEqual(body.success, false);
  });
});
