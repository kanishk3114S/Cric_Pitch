// src/utils/dossierSections.js
// Turns a dossier into an ordered list of sections, each with its own Markdown, so the
// reader, the per-section copy buttons and "copy all" can never disagree.

const lines = (items, format) => items.map(format).join('\n');

const DEFINITIONS = [
  ['summary', 'Executive summary', (r) => (r.executiveSummary ? [r.executiveSummary] : []), (v) => v[0]],
  ['context', 'Pre-match context', (r) => r.preMatchContext, (v) => lines(v, (c) => `- **${c.angle}**: ${c.detail}`)],
  ['chronology', 'Key chronology', (r) => r.keyChronology, (v) => lines(v, (k) => `- **${k.timestampOrDate}**: ${k.eventDescription}${k.significance ? ` (Why it mattered: ${k.significance})` : ''}`)],
  ['tactics', 'Tactical breakdown', (r) => r.tacticalBreakdown, (v) => v.map((t) => `### ${t.subheading}\n${t.analysis}${t.supportingData ? `\n*Supporting data: ${t.supportingData}*` : ''}`).join('\n\n')],
  ['quotes', 'Verified quotes', (r) => r.verifiedQuotes, (v) => v.map((q) => `> "${q.quote}"\n> — **${q.speaker}**${q.context ? ` (${q.context})` : ''}`).join('\n\n')],
  ['stats', 'Statistical highlights', (r) => r.statHighlights, (v) => lines(v, (s) => `- **${s.metric}**: ${s.value}${s.historicalContext ? ` (${s.historicalContext})` : ''}`)],
  ['photos', 'Archive photos', (_r, d) => d.collectedImages, (v) => lines(v, (i) => `- [${i.title || 'Match photograph'}](${i.url})`)],
  ['sources', 'Sources', (r) => r.sources, (v) => lines(v, (s) => `- [${s.title || s.url}](${s.url})`)],
];

/** @returns {{ id: string, title: string, items: any[], markdown: string }[]} non-empty sections only */
export function getDossierSections(dossier) {
  const report = dossier?.synthesizedReport || {};
  return DEFINITIONS.flatMap(([id, title, pick, toMarkdown]) => {
    const items = pick(report, dossier || {});
    if (!Array.isArray(items) || !items.length) return [];
    return [{ id, title, items, markdown: `## ${title}\n${toMarkdown(items)}` }];
  });
}

export function dossierToMarkdown(dossier) {
  const compiled = new Date(dossier.generatedAt).toLocaleDateString();
  return [`# ${dossier.topic}: research dossier\nCompiled on ${compiled}`, ...getDossierSections(dossier).map((s) => s.markdown)].join('\n\n');
}
