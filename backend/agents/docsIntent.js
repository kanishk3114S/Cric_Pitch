// agents/docsIntent.js
// Detects natural-language Google Docs instructions inside the existing prompt
// fields (topic, preContext / keyPoints, optional agentPrompt), and strips them
// back out so the cricket topic stays clean for search and synthesis.
//
// Deliberately conservative: "documentary" never matches (\bdocument\b requires a
// word boundary), so ordinary script prompts keep the fast deterministic path.

const DOCS_PATTERNS = [
  /\bgoogle[\s-]*(docs?|drive)\b/i,
  /\bg-?docs?\b/i,
  /\b(save|post|push|export|write|upload|create|make|update|append|add|edit|rewrite|replace|delete|remove|trash|read|open|load|fetch|sync|check|use|find|list|pull|search)\b[^.\n]{0,80}?\b(docs?|document)\b/i,
  /\b(my|existing|new|that|this)\s+(?:['"‘“][^'"’”]{1,80}['"’”]\s+)?(docs?|document)\b/i,
];

/** True if a single string contains a Google Docs instruction. */
export function containsDocsInstruction(text) {
  if (typeof text !== 'string' || !text.trim()) return false;
  return DOCS_PATTERNS.some((re) => re.test(text));
}

/**
 * @param {Array<string|undefined|null>} texts
 * @returns {{ requested: boolean, matches: string[] }}
 */
export function detectDocsIntent(texts) {
  const matches = (texts || []).filter((t) => containsDocsInstruction(t));
  return { requested: matches.length > 0, matches };
}

const SEGMENT_SPLIT = /(\s*(?:—|–|;|\||,|\s-\s|\.\s+|\s+and\s+|\s+then\s+|\s+&\s+)\s*)/i;

/**
 * Removes Docs-instruction clauses from a topic string while preserving the
 * original separators between the clauses that remain.
 * "2019 WC Final overthrow — save research to Google Docs" → "2019 WC Final overthrow"
 * Returns null when nothing meaningful is left.
 */
export function stripDocsInstructions(text) {
  if (typeof text !== 'string') return null;
  const tokens = text.split(SEGMENT_SPLIT);
  let out = '';
  let pendingSep = '';
  let hasKept = false;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const isSep = i % 2 === 1;
    if (isSep) {
      pendingSep = tok;
      continue;
    }
    if (!tok.trim() || containsDocsInstruction(tok)) {
      pendingSep = '';
      continue;
    }
    out += (hasKept ? pendingSep : '') + tok;
    hasKept = true;
    pendingSep = '';
  }

  const cleaned = out.replace(/[\s,;:—–-]+$/u, '').replace(/^[\s,;:—–-]+/u, '').trim();
  return cleaned.length >= 3 ? cleaned : null;
}

// "<write verb> … <generated output> … <Docs target>" inside one clause.
const SAVE_GENERATED =
  /\b(save|export|write|upload|create|make|put|store|add|append|push|post|sync|copy)\b[^.\n,;]{0,80}?\b(dossier|research|report|script|findings|output|results?)\b[^.\n,;]{0,80}?\b(google|g-?docs?|docs?|document|drive)\b/i;

/**
 * True when a Docs instruction asks to save the generated dossier/script itself
 * ("Save the final dossier to a new Google Doc", "append the new findings to my doc").
 * Reading research from Docs ("read my research notes from Google Docs") does not count.
 * @param {Array<string|undefined|null>} texts
 */
export function requestsGeneratedOutputSave(texts) {
  return (texts || []).some(
    (t) => typeof t === 'string' && containsDocsInstruction(t) && SAVE_GENERATED.test(t)
  );
}

const EXISTING_DOC = /\b(existing|append|update|edit|replace|same|current)\b/i;

/**
 * True when the user asked to save the generated output into a NEW doc
 * ("Save the final dossier to a new Google Doc"), as opposed to an existing one.
 * @param {Array<string|undefined|null>} texts
 */
export function requestsNewDocForGeneratedOutput(texts) {
  return (texts || []).some(
    (t) => typeof t === 'string' && containsDocsInstruction(t) && SAVE_GENERATED.test(t) && !EXISTING_DOC.test(t)
  );
}

/**
 * Splits a list of lines into topical lines and Docs-instruction lines.
 * @param {string[]} lines
 */
export function partitionDocsLines(lines) {
  const topical = [];
  const instructions = [];
  for (const line of lines || []) {
    if (typeof line !== 'string' || !line.trim()) continue;
    if (containsDocsInstruction(line)) instructions.push(line);
    else topical.push(line);
  }
  return { topical, instructions };
}
