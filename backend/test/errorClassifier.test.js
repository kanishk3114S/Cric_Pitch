import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { classifyError } from '../middleware/errorClassifier.js';

describe('Error Classifier Suite', () => {
  it('classifies 429 quota exhaustion errors correctly', () => {
    const error = new Error('Resource has been exhausted (e.g. check quota).');
    error.statusCode = 429;
    const classified = classifyError(error);

    assert.strictEqual(classified.statusCode, 429);
    assert.strictEqual(classified.errorType, 'QUOTA_EXHAUSTED');
    assert.strictEqual(classified.retryable, false);
    assert.ok(classified.actionHint.includes('quota'));
  });

  it('classifies transient rate limit errors correctly', () => {
    const error = new Error('Rate limit exceeded: TPM limit reached.');
    error.statusCode = 429;
    const classified = classifyError(error);

    assert.strictEqual(classified.statusCode, 429);
    assert.strictEqual(classified.errorType, 'RATE_LIMITED');
    assert.strictEqual(classified.retryable, true);
    assert.ok(classified.actionHint.includes('20-30 seconds'));
  });

  it('classifies 401 authentication failures correctly', () => {
    const error = new Error('API key not valid. Please pass a valid API key.');
    error.statusCode = 401;
    const classified = classifyError(error);

    assert.strictEqual(classified.statusCode, 401);
    assert.strictEqual(classified.errorType, 'AUTH_FAILURE');
    assert.strictEqual(classified.retryable, false);
    assert.ok(classified.actionHint.includes('GEMINI_API_KEY'));
  });

  it('classifies timeouts and connection aborts', () => {
    const error = new Error('Model gemini-3.5-flash timed out after 40 seconds');
    error.statusCode = 504;
    const classified = classifyError(error);

    assert.strictEqual(classified.statusCode, 504);
    assert.strictEqual(classified.errorType, 'TIMEOUT');
    assert.strictEqual(classified.retryable, true);
  });

  it('classifies 400 validation errors', () => {
    const error = new Error('Topic must be at least 3 characters long.');
    error.statusCode = 400;
    const classified = classifyError(error);

    assert.strictEqual(classified.statusCode, 400);
    assert.strictEqual(classified.errorType, 'VALIDATION_ERROR');
    assert.strictEqual(classified.retryable, false);
  });

  it('parses embedded JSON error payloads from upstream APIs', () => {
    const error = new Error('Error calling upstream: {"error":{"code":429,"message":"Quota exceeded for quota metric \'Generate Content API requests\'"}}');
    const classified = classifyError(error);

    assert.strictEqual(classified.statusCode, 429);
    assert.strictEqual(classified.errorType, 'QUOTA_EXHAUSTED');
    assert.ok(classified.message.includes('Quota exceeded'));
  });

  it('handles unknown generic errors with graceful 500 fallback', () => {
    const error = new Error('Unexpected internal fault in worker thread');
    const classified = classifyError(error);

    assert.strictEqual(classified.statusCode, 500);
    assert.strictEqual(classified.errorType, 'SERVER_ERROR');
    assert.strictEqual(classified.retryable, true);
  });
});
