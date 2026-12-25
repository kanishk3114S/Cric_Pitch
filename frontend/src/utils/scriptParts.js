// src/utils/scriptParts.js
// Shared shape and exports for a generated 3-part script.

export const SCRIPT_PARTS = [
  { key: 'intro', label: 'Intro', title: 'Part 1: Intro', subtitle: 'The hook and the stakes' },
  { key: 'main', label: 'Main', title: 'Part 2: Main', subtitle: 'The battle and the turnaround' },
  { key: 'outro', label: 'Outro', title: 'Part 3: Outro', subtitle: 'The climax and the legacy' },
];

/**
 * Splits a script into what is read aloud and what is not:
 * [{ type: 'speech' | 'pause' | 'cue', text }]. Cues are editing notes such as
 * "[VISUAL: drone shot]", which the model adds between spoken lines.
 */
export function splitScriptText(text) {
  return String(text || '')
    .split(/(\[[^\][]+\])/)
    .filter(Boolean)
    .map((chunk) => {
      if (/^\[pause\b[^\]]*\]$/i.test(chunk)) return { type: 'pause', text: chunk };
      if (/^\[[^\][]+\]$/.test(chunk)) return { type: 'cue', text: chunk.slice(1, -1) };
      return { type: 'speech', text: chunk };
    });
}

export function countSpokenWords(text) {
  const spoken = splitScriptText(text).filter((c) => c.type === 'speech').map((c) => c.text).join(' ');
  return spoken.split(/\s+/).filter(Boolean).length;
}

export function scriptToMarkdown(script) {
  const parts = SCRIPT_PARTS.map((p) => `## ${p.title}\n${script.sections?.[p.key] || ''}`);
  return [`# ${script.title}\n${script.wordCount} words, ${script.estimatedDurationMinutes}`, ...parts].join('\n\n');
}

/** Pixels per second that finish `scrollable` pixels in the time `words` take to read aloud. */
export function scrollSpeed({ scrollable, words, wordsPerMinute }) {
  if (scrollable <= 0 || words <= 0) return 0;
  return scrollable / ((words / wordsPerMinute) * 60);
}
