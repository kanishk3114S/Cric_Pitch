// src/utils/docsIntent.js
// Client-side mirror of backend/agents/docsIntent.js, used only for UI hints
// (telemetry panel, hint pills). The backend remains the source of truth.

const DOCS_PATTERNS = [
  /\bgoogle[\s-]*(docs?|drive)\b/i,
  /\bg-?docs?\b/i,
  /\b(save|post|push|export|write|upload|create|make|update|append|add|edit|rewrite|replace|delete|remove|trash|read|open|load|fetch|sync|check|use|find|list|pull|search)\b[^.\n]{0,80}?\b(docs?|document)\b/i,
  /\b(my|existing|new|that|this)\s+(?:['"\u2018\u201C][^'"\u2019\u201D]{1,80}['"\u2019\u201D]\s+)?(docs?|document)\b/i,
];

export function containsDocsInstruction(text) {
  if (typeof text !== 'string' || !text.trim()) return false;
  return DOCS_PATTERNS.some((re) => re.test(text));
}

export function hasDocsIntent(texts) {
  return (texts || []).some((t) => containsDocsInstruction(t));
}

/**
 * Builds the research preContext so Google Docs instruction lines are never cut by
 * the 5-angle limit: up to 5 topical angles + up to 2 Docs instruction lines.
 */
export function buildPreContext(text, maxAngles = 5, maxInstructions = 2) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const topical = lines.filter((l) => !containsDocsInstruction(l)).slice(0, maxAngles);
  const instructions = lines.filter((l) => containsDocsInstruction(l)).slice(0, maxInstructions);
  return [...topical, ...instructions];
}
