// utils/geminiModels.js
// The one Gemini fallback list, shared by the research, script and agent clients.
// Google's model listing also shows models that answer 404 for newer accounts, so
// check a model with a real generateContent call before adding it here.

export const GEMINI_MODELS = Object.freeze([
  // Fast tier: answers in seconds
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  // Larger models: slower, used when the fast tier is overloaded
  'gemini-flash-latest',
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.8-flash',
  'gemini-3.7-flash',
]);

// Thinking counts against maxOutputTokens. At their default level the larger models
// used most of a 4096 limit on it and returned scripts cut off mid-sentence.
export const GEMINI_OUTPUT_CONFIG = Object.freeze({
  maxOutputTokens: 8192,
  thinkingConfig: Object.freeze({ thinkingLevel: 'LOW' }),
});

// A model may take 40s to time out, and the browser gives up after 240s. Not starting
// another model after 180s leaves room for the last one to finish or fail cleanly.
export const FALLBACK_BUDGET_MS = 180000;

/** Yields models in order until the time budget for starting a new one is spent. */
export function* modelsWithinBudget(models = GEMINI_MODELS, budgetMs = FALLBACK_BUDGET_MS, now = Date.now) {
  const startedAt = now();
  for (const model of models) {
    if (now() - startedAt >= budgetMs) return;
    yield model;
  }
}
