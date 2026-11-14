import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateResearchInput,
  validateScriptInput,
  validatePdfExportInput,
} from '../middleware/validator.js';

function createMockReqRes(body = {}) {
  const req = { body, sanitized: null };
  const res = {};
  let nextCalledWith = undefined;
  const next = (err) => {
    nextCalledWith = err;
  };
  return { req, res, next, getNextError: () => nextCalledWith };
}

describe('Input Validation Middleware Suite', () => {
  describe('validateResearchInput', () => {
    it('accepts valid topic and options', () => {
      const { req, res, next, getNextError } = createMockReqRes({
        topic: '2019 World Cup Final Overthrow',
        preContext: ['Ben Stokes batting', 'Martin Guptill throw'],
        researchLength: 600,
        includeMedia: true,
      });

      validateResearchInput(req, res, next);
      assert.strictEqual(getNextError(), undefined);
      assert.ok(req.sanitized);
      assert.strictEqual(req.sanitized.topic, '2019 World Cup Final Overthrow');
      assert.strictEqual(req.sanitized.researchLength, 600);
      assert.strictEqual(req.sanitized.includeMedia, true);
      assert.strictEqual(req.sanitized.preContext.length, 2);
    });

    it('rejects missing or empty topic', () => {
      const { req, res, next, getNextError } = createMockReqRes({ topic: '   ' });
      validateResearchInput(req, res, next);
      const err = getNextError();
      assert.ok(err);
      assert.strictEqual(err.statusCode, 400);
    });

    it('rejects topic shorter than 3 characters', () => {
      const { req, res, next, getNextError } = createMockReqRes({ topic: 'ab' });
      validateResearchInput(req, res, next);
      const err = getNextError();
      assert.ok(err);
      assert.strictEqual(err.statusCode, 400);
    });

    it('rejects topic longer than 300 characters', () => {
      const { req, res, next, getNextError } = createMockReqRes({ topic: 'a'.repeat(301) });
      validateResearchInput(req, res, next);
      const err = getNextError();
      assert.ok(err);
      assert.strictEqual(err.statusCode, 400);
    });

    it('rejects more than 8 preContext angles', () => {
      const { req, res, next, getNextError } = createMockReqRes({
        topic: 'Ashes 2023 Headingley',
        preContext: ['1', '2', '3', '4', '5', '6', '7', '8', '9'],
      });
      validateResearchInput(req, res, next);
      const err = getNextError();
      assert.ok(err);
      assert.strictEqual(err.statusCode, 400);
    });

    it('rejects invalid researchLength range', () => {
      const { req, res, next, getNextError } = createMockReqRes({
        topic: 'Ind vs Pak 2022',
        researchLength: 5000,
      });
      validateResearchInput(req, res, next);
      const err = getNextError();
      assert.ok(err);
      assert.strictEqual(err.statusCode, 400);
    });

    it('blocks prototype pollution payload', () => {
      const pollutedBody = JSON.parse('{"topic":"Ind vs Pak","__proto__":{"polluted":true}}');
      const { req, res, next, getNextError } = createMockReqRes(pollutedBody);
      validateResearchInput(req, res, next);
      const err = getNextError();
      assert.ok(err);
      assert.strictEqual(err.statusCode, 400);
    });
  });

  describe('validateScriptInput', () => {
    it('accepts valid script parameters', () => {
      const { req, res, next, getNextError } = createMockReqRes({
        topic: 'Virat Kohli 82* vs Pakistan',
        keyPoints: ['India 31/4 collapse', 'Straight six off Haris Rauf'],
        researchDossier: { topic: 'Kohli 82*' },
      });

      validateScriptInput(req, res, next);
      assert.strictEqual(getNextError(), undefined);
      assert.ok(req.sanitized);
      assert.strictEqual(req.sanitized.topic, 'Virat Kohli 82* vs Pakistan');
      assert.strictEqual(req.sanitized.keyPoints.length, 2);
    });

    it('rejects non-array keyPoints', () => {
      const { req, res, next, getNextError } = createMockReqRes({
        topic: 'Stokes 135 Headingley',
        keyPoints: 'Single string instead of array',
      });

      validateScriptInput(req, res, next);
      const err = getNextError();
      assert.ok(err);
      assert.strictEqual(err.statusCode, 400);
    });

    it('rejects more than 10 keyPoints', () => {
      const { req, res, next, getNextError } = createMockReqRes({
        topic: 'T20 World Cup 2024 Final',
        keyPoints: Array.from({ length: 11 }, (_, i) => `Point ${i + 1}`),
      });

      validateScriptInput(req, res, next);
      const err = getNextError();
      assert.ok(err);
      assert.strictEqual(err.statusCode, 400);
    });

    it('rejects keyPoint exceeding 350 characters', () => {
      const { req, res, next, getNextError } = createMockReqRes({
        topic: 'Headingley 2019',
        keyPoints: ['Valid point', 'x'.repeat(351)],
      });

      validateScriptInput(req, res, next);
      const err = getNextError();
      assert.ok(err);
      assert.strictEqual(err.statusCode, 400);
    });
  });

  describe('validatePdfExportInput', () => {
    it('accepts valid dossier object', () => {
      const { req, res, next, getNextError } = createMockReqRes({
        dossier: {
          topic: '2011 World Cup Final',
          synthesizedReport: { executiveSummary: 'Dhoni finishes off in style.' },
        },
      });

      validatePdfExportInput(req, res, next);
      assert.strictEqual(getNextError(), undefined);
      assert.ok(req.sanitized.dossier);
    });

    it('rejects missing or empty dossier', () => {
      const { req, res, next, getNextError } = createMockReqRes({});
      validatePdfExportInput(req, res, next);
      const err = getNextError();
      assert.ok(err);
      assert.strictEqual(err.statusCode, 400);
    });

    it('rejects dossier missing topic', () => {
      const { req, res, next, getNextError } = createMockReqRes({
        dossier: { synthesizedReport: {} },
      });
      validatePdfExportInput(req, res, next);
      const err = getNextError();
      assert.ok(err);
      assert.strictEqual(err.statusCode, 400);
    });
  });
});
