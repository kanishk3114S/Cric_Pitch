import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { FALLBACK_BUDGET_MS, GEMINI_MODELS, modelsWithinBudget } from '../utils/geminiModels.js';

describe('Gemini fallback list', () => {
  it('has no duplicates and none of the retired models', () => {
    assert.equal(new Set(GEMINI_MODELS).size, GEMINI_MODELS.length);
    for (const m of GEMINI_MODELS) assert.doesNotMatch(m, /^gemini-(1\.5|2\.0|2\.5)-/);
  });

  it('offers every model in order when failures are fast', () => {
    assert.deepEqual([...modelsWithinBudget()], [...GEMINI_MODELS]);
  });

  it('ends before the 240s browser timeout even if every model hangs for 40s', () => {
    let clock = 0;
    let tried = 0;
    for (const model of modelsWithinBudget(GEMINI_MODELS, FALLBACK_BUDGET_MS, () => clock)) {
      assert.ok(model);
      tried += 1;
      clock += 40000;
    }
    assert.equal(tried, 5);
    assert.ok(clock < 240000);
  });
});
