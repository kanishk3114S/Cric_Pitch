// mcp/docStructure.js
// Pure helpers for reasoning about Google Docs document structure.
// Shared by the MCP server (to execute edits) and the agent confirmation gate
// (to build exact previews), so both sides resolve ranges identically.
//
// Google Docs indexes are UTF-16 code units, which is exactly what JS string
// lengths measure, so offsets computed here map 1:1 onto Docs API indexes.

const HEADING_LEVELS = {
  TITLE: 0,
  HEADING_1: 1,
  HEADING_2: 2,
  HEADING_3: 3,
  HEADING_4: 4,
  HEADING_5: 5,
  HEADING_6: 6,
};

/**
 * Collects the plain text of a paragraph element list.
 */
function paragraphText(paragraph) {
  return (paragraph?.elements || [])
    .map((el) => el?.textRun?.content || '')
    .join('');
}

/**
 * Flattens a Docs `body.content` array into ordered paragraph descriptors.
 * Table cells are walked recursively so their text is searchable too.
 *
 * @returns {Array<{startIndex:number,endIndex:number,text:string,namedStyleType:string,headingLevel:number|null,bullet:boolean,inTable:boolean}>}
 */
export function extractParagraphs(document) {
  const out = [];

  const walk = (content, inTable) => {
    for (const el of content || []) {
      if (el?.paragraph) {
        const namedStyleType = el.paragraph.paragraphStyle?.namedStyleType || 'NORMAL_TEXT';
        const level = Object.prototype.hasOwnProperty.call(HEADING_LEVELS, namedStyleType)
          ? HEADING_LEVELS[namedStyleType]
          : null;
        out.push({
          startIndex: Number(el.startIndex ?? 0),
          endIndex: Number(el.endIndex ?? 0),
          text: paragraphText(el.paragraph),
          namedStyleType,
          headingLevel: level,
          bullet: Boolean(el.paragraph.bullet),
          inTable,
        });
      } else if (el?.table) {
        for (const row of el.table.tableRows || []) {
          for (const cell of row.tableCells || []) {
            walk(cell.content, true);
          }
        }
      } else if (el?.tableOfContents) {
        walk(el.tableOfContents.content, true);
      }
    }
  };

  walk(document?.body?.content, false);
  return out;
}

/**
 * Returns the end index of the document body (the index just past the final newline).
 */
export function getBodyEndIndex(document) {
  const content = document?.body?.content || [];
  const last = content[content.length - 1];
  return Number(last?.endIndex ?? 1);
}

/**
 * Plain text of the whole document, paragraphs concatenated in order.
 */
export function documentPlainText(paragraphs) {
  return paragraphs.map((p) => p.text).join('');
}

/**
 * Returns the exact document text covered by [startIndex, endIndex).
 */
export function textInRange(paragraphs, startIndex, endIndex) {
  let out = '';
  for (const p of paragraphs) {
    if (p.endIndex <= startIndex || p.startIndex >= endIndex) continue;
    const from = Math.max(startIndex, p.startIndex) - p.startIndex;
    const to = Math.min(endIndex, p.endIndex) - p.startIndex;
    out += p.text.slice(from, to);
  }
  return out;
}

const normalizeHeading = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[‘’“”"'`]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Locates a section by its heading text and returns the range it spans.
 *
 * Matching order: exact styled heading → styled heading containing the target →
 * exact plain paragraph text (for docs written without heading styles).
 * The section ends at the next heading of the same or higher level (or doc end).
 *
 * @returns {null | {headingStart:number, headingEnd:number, bodyStart:number, sectionEnd:number, headingText:string, headingLevel:number|null}}
 */
export function findSection(paragraphs, heading, bodyEndIndex) {
  const target = normalizeHeading(heading);
  if (!target) return null;

  const topLevel = paragraphs.filter((p) => !p.inTable);
  const isHeading = (p) => p.headingLevel !== null;

  let idx = topLevel.findIndex((p) => isHeading(p) && normalizeHeading(p.text) === target);
  if (idx === -1) idx = topLevel.findIndex((p) => isHeading(p) && normalizeHeading(p.text).includes(target));
  if (idx === -1) idx = topLevel.findIndex((p) => normalizeHeading(p.text) === target);
  if (idx === -1) return null;

  const headingPara = topLevel[idx];
  const level = headingPara.headingLevel;
  const maxDeletableEnd = Math.max(1, bodyEndIndex - 1);

  let sectionEnd = maxDeletableEnd;
  for (let i = idx + 1; i < topLevel.length; i++) {
    const p = topLevel[i];
    if (!isHeading(p)) continue;
    if (level === null || p.headingLevel <= level) {
      sectionEnd = p.startIndex;
      break;
    }
  }

  return {
    headingStart: headingPara.startIndex,
    headingEnd: Math.min(headingPara.endIndex, maxDeletableEnd),
    bodyStart: headingPara.endIndex,
    sectionEnd: Math.min(sectionEnd, maxDeletableEnd),
    headingText: headingPara.text.replace(/\n$/, ''),
    headingLevel: level,
  };
}

/**
 * Validates an explicit [startIndex, endIndex) deletion range against the body.
 * Docs forbids deleting the final newline of the body, so endIndex must be < bodyEnd.
 */
export function validateDeleteRange(startIndex, endIndex, bodyEndIndex) {
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex)) {
    return 'startIndex and endIndex must be integers.';
  }
  if (startIndex < 1) return 'startIndex must be >= 1.';
  if (endIndex <= startIndex) return 'endIndex must be greater than startIndex.';
  if (endIndex > bodyEndIndex - 1) {
    return `endIndex ${endIndex} exceeds the deletable body end (${bodyEndIndex - 1}).`;
  }
  return null;
}

// ── Lightweight markdown → Docs batchUpdate formatting ─────────────────────

const HEADING_PREFIX = /^(#{1,3})\s+(.*)$/;
const BULLET_PREFIX = /^\s*[-*•]\s+(.*)$/;

/**
 * Parses a single line's inline **bold** markers.
 * @returns {{ text: string, boldRanges: Array<[number, number]> }}
 */
function parseInlineBold(line) {
  const boldRanges = [];
  let text = '';
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  let m;
  while ((m = re.exec(line)) !== null) {
    text += line.slice(last, m.index);
    const start = text.length;
    text += m[1];
    boldRanges.push([start, text.length]);
    last = m.index + m[0].length;
  }
  text += line.slice(last);
  return { text, boldRanges };
}

/**
 * Converts lightweight markdown (#/##/### headings, "- " bullets, **bold**) into
 * plain text plus Docs formatting requests anchored at `insertIndex`.
 *
 * @param {string} markdown
 * @param {number} insertIndex - Docs index where `text` will be inserted
 * @param {object} [opts]
 * @param {string} [opts.prefix=''] - Raw text inserted before the content (e.g. "\n").
 *        It is not styled, so the paragraph it belongs to keeps its own style.
 * @param {boolean} [opts.trailingNewline=false] - Append a final "\n" so the content
 *        forms complete paragraphs ahead of whatever follows the insertion point.
 * @param {boolean} [opts.clearBullets=false] - Strip inherited bullets from non-bullet lines.
 * @returns {{ text: string, requests: object[] }}
 */
export function buildFormattedInsert(markdown, insertIndex, opts = {}) {
  const { prefix = '', trailingNewline = false, clearBullets = false } = opts;
  const rawLines = String(markdown ?? '').replace(/\r\n?/g, '\n').split('\n');

  const lines = rawLines.map((raw) => {
    let kind = 'normal';
    let body = raw;
    const h = raw.match(HEADING_PREFIX);
    const b = !h && raw.match(BULLET_PREFIX);
    if (h) {
      kind = `HEADING_${h[1].length}`;
      body = h[2];
    } else if (b) {
      kind = 'bullet';
      body = b[1];
    }
    const { text, boldRanges } = parseInlineBold(body);
    return { kind, text, boldRanges };
  });

  const contentText = lines.map((l) => l.text).join('\n') + (trailingNewline ? '\n' : '');
  const text = prefix + contentText;

  const requests = [{ insertText: { location: { index: insertIndex }, text } }];

  const contentStart = insertIndex + prefix.length;
  const contentEnd = contentStart + contentText.length;
  if (contentText.length === 0) return { text, requests };

  // Reset inherited paragraph style across the inserted content first.
  requests.push({
    updateParagraphStyle: {
      range: { startIndex: contentStart, endIndex: Math.max(contentStart + 1, contentEnd) },
      paragraphStyle: { namedStyleType: 'NORMAL_TEXT' },
      fields: 'namedStyleType',
    },
  });

  const styleRequests = [];
  const bulletRanges = [];
  const nonBulletRanges = [];
  let cursor = contentStart;

  lines.forEach((line, i) => {
    const lineStart = cursor;
    const lineEnd = lineStart + line.text.length;
    // Paragraph range covers the line plus its newline (if any exists after it).
    const isLast = i === lines.length - 1;
    const paraEnd = isLast && !trailingNewline ? Math.max(lineEnd, lineStart + 1) : lineEnd + 1;

    if (line.kind.startsWith('HEADING_') && line.text.length > 0) {
      styleRequests.push({
        updateParagraphStyle: {
          range: { startIndex: lineStart, endIndex: paraEnd },
          paragraphStyle: { namedStyleType: line.kind },
          fields: 'namedStyleType',
        },
      });
    }

    if (line.kind === 'bullet' && line.text.length > 0) {
      bulletRanges.push([lineStart, paraEnd]);
    } else {
      nonBulletRanges.push([lineStart, paraEnd]);
    }

    for (const [s, e] of line.boldRanges) {
      if (e > s) {
        styleRequests.push({
          updateTextStyle: {
            range: { startIndex: lineStart + s, endIndex: lineStart + e },
            textStyle: { bold: true },
            fields: 'bold',
          },
        });
      }
    }

    cursor = lineEnd + 1;
  });

  requests.push(...styleRequests);

  if (clearBullets && nonBulletRanges.length) {
    requests.push({
      deleteParagraphBullets: {
        range: { startIndex: contentStart, endIndex: Math.max(contentStart + 1, contentEnd) },
      },
    });
  }

  // Merge contiguous bullet ranges into single createParagraphBullets requests.
  const merged = [];
  for (const [s, e] of bulletRanges) {
    const prev = merged[merged.length - 1];
    if (prev && prev[1] >= s) prev[1] = Math.max(prev[1], e);
    else merged.push([s, e]);
  }
  for (const [s, e] of merged) {
    requests.push({
      createParagraphBullets: {
        range: { startIndex: s, endIndex: e },
        bulletPreset: 'BULLET_DISC_CIRCLE_SQUARE',
      },
    });
  }

  return { text, requests };
}

/**
 * Strips lightweight markdown markers so previews show what the reader will see.
 */
export function markdownToPlainText(markdown) {
  return String(markdown ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => {
      const h = line.match(HEADING_PREFIX);
      if (h) return h[2];
      const b = line.match(BULLET_PREFIX);
      if (b) return `• ${b[1]}`;
      return line;
    })
    .join('\n')
    .replace(/\*\*(.+?)\*\*/g, '$1');
}
