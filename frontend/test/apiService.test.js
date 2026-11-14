import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeApiError } from '../src/services/api.js';

describe('Frontend API Service & Error Normalization Suite', () => {
  it('normalizes 429 quota exhaustion response into structured ApiError', () => {
    const rawError = {
      response: {
        status: 429,
        data: {
          error: 'Resource has been exhausted (check quota).',
          errorType: 'QUOTA_EXHAUSTED',
          retryable: false,
          actionHint: 'Check your Google AI Studio quota allowance.',
        },
      },
    };

    const norm = normalizeApiError(rawError);
    assert.strictEqual(norm.name, 'ApiError');
    assert.strictEqual(norm.statusCode, 429);
    assert.strictEqual(norm.errorType, 'QUOTA_EXHAUSTED');
    assert.strictEqual(norm.retryable, false);
    assert.ok(norm.actionHint.includes('quota'));
  });

  it('normalizes network connection failure into descriptive NetworkError', () => {
    const networkError = {
      code: 'ERR_NETWORK',
      message: 'Network Error',
    };

    const norm = normalizeApiError(networkError);
    assert.strictEqual(norm.name, 'NetworkError');
    assert.strictEqual(norm.statusCode, 503);
    assert.strictEqual(norm.retryable, true);
    assert.ok(norm.message.includes('Cannot connect to CricPitch backend server'));
  });

  it('normalizes client-side timeout into TimeoutError', () => {
    const timeoutError = {
      code: 'ECONNABORTED',
      message: 'timeout of 120000ms exceeded',
    };

    const norm = normalizeApiError(timeoutError);
    assert.strictEqual(norm.name, 'TimeoutError');
    assert.strictEqual(norm.statusCode, 504);
    assert.strictEqual(norm.errorType, 'TIMEOUT');
    assert.strictEqual(norm.retryable, true);
    assert.ok(norm.actionHint.includes('retrying'));
  });

  it('normalizes 400 validation errors and marks them non-retryable', () => {
    const validationError = {
      response: {
        status: 400,
        data: {
          error: 'Topic must be at least 3 characters long.',
          errorType: 'VALIDATION_ERROR',
        },
      },
    };

    const norm = normalizeApiError(validationError);
    assert.strictEqual(norm.statusCode, 400);
    assert.strictEqual(norm.errorType, 'VALIDATION_ERROR');
    assert.strictEqual(norm.retryable, false);
  });
});
