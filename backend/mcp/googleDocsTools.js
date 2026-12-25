// mcp/googleDocsTools.js
// Tool contracts + handlers for the CricPitch Google Docs & Drive MCP server.
//
// Handlers receive injected `docs` (Docs API v1) and `drive` (Drive API v3) clients,
// which keeps them unit-testable with mocked googleapis objects. Every handler
// validates its arguments with zod *before* any Google API call is made.

import { z } from 'zod';
import {
  extractParagraphs,
  getBodyEndIndex,
  documentPlainText,
  findSection,
  textInRange,
  validateDeleteRange,
  buildFormattedInsert,
} from './docStructure.js';

export const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';
export const DOC_URL = (id) => `https://docs.google.com/document/d/${id}/edit`;

const MAX_READ_CHARS = 60000;
const MAX_PARAGRAPH_META = 2000;
const MAX_WRITE_CHARS = 100000;

/** Read-only vs mutating classification (consumed by the agent confirmation gate). */
export const READ_ONLY_DOC_TOOLS = Object.freeze(['gdocs_list_docs', 'gdocs_read_doc']);
export const MUTATING_DOC_TOOLS = Object.freeze([
  'gdocs_create_doc',
  'gdocs_append_text',
  'gdocs_replace_text',
  'gdocs_delete_range',
  'gdocs_delete_doc',
]);

// ── Shared argument schemas ────────────────────────────────────────────────

const documentId = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_-]{10,200}$/, 'documentId must be a Google Docs file ID (letters, digits, "-" or "_").')
  .describe('Google Docs document ID (from gdocs_list_docs or a docs.google.com URL).');

const folderId = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_-]{10,200}$/, 'folderId must be a Google Drive folder ID.');

export const toolInputSchemas = {
  gdocs_list_docs: z.object({
    query: z.string().trim().max(200).optional()
      .describe('Words to match in the document title. Omit to list recent docs.'),
    limit: z.number().int().min(1).max(25).optional()
      .describe('Maximum documents to return (1-25, default 10).'),
    scope: z.enum(['auto', 'folder', 'all']).optional()
      .describe('"folder" = only the CricPitch Drive folder, "all" = whole Drive, "auto" (default) = folder first, then whole Drive if nothing matches.'),
  }),

  gdocs_read_doc: z.object({
    documentId,
    maxChars: z.number().int().min(500).max(MAX_READ_CHARS).optional()
      .describe(`Maximum characters of plain text to return (default ${MAX_READ_CHARS}).`),
  }),

  gdocs_create_doc: z.object({
    title: z.string().trim().min(1).max(200).describe('Title of the new Google Doc.'),
    content: z.string().max(MAX_WRITE_CHARS)
      .describe('Document body. Supports "# ", "## ", "### " headings, "- " bullets and **bold**.'),
    folderId: folderId.optional()
      .describe('Optional Drive folder ID. Defaults to the configured CricPitch folder.'),
  }),

  gdocs_append_text: z.object({
    documentId,
    text: z.string().min(1).max(MAX_WRITE_CHARS)
      .describe('Text to insert. Supports "# " headings, "- " bullets and **bold**.'),
    position: z.enum(['end', 'start']).optional()
      .describe('Insert at the end (default) or start of the document.'),
    afterHeading: z.string().trim().min(1).max(200).optional()
      .describe('Insert at the end of the section with this heading instead of at the document end/start.'),
  }),

  gdocs_replace_text: z.object({
    documentId,
    findText: z.string().min(1).max(5000).optional()
      .describe('Exact text to find (every occurrence is replaced). Use this OR sectionHeading.'),
    sectionHeading: z.string().trim().min(1).max(200).optional()
      .describe('Heading of a section whose body (everything under the heading) is replaced. Use this OR findText.'),
    replaceText: z.string().max(MAX_WRITE_CHARS)
      .describe('Replacement text. Section replacements support "# " headings, "- " bullets and **bold**.'),
    matchCase: z.boolean().optional().describe('Case-sensitive match for findText (default true).'),
  }).refine((v) => Boolean(v.findText) !== Boolean(v.sectionHeading), {
    message: 'Provide exactly one of findText or sectionHeading.',
  }),

  gdocs_delete_range: z.object({
    documentId,
    sectionHeading: z.string().trim().min(1).max(200).optional()
      .describe('Delete the section under this heading. Use this OR startIndex/endIndex.'),
    includeHeading: z.boolean().optional()
      .describe('When deleting a section, also delete the heading line itself (default true).'),
    startIndex: z.number().int().min(1).optional().describe('Start index (inclusive) from gdocs_read_doc paragraph metadata.'),
    endIndex: z.number().int().min(2).optional().describe('End index (exclusive) from gdocs_read_doc paragraph metadata.'),
    expectedText: z.string().max(MAX_WRITE_CHARS).optional()
      .describe('Safety check: the exact text expected inside [startIndex, endIndex). Deletion is refused if the document changed.'),
  }).refine(
    (v) => Boolean(v.sectionHeading) !== (v.startIndex !== undefined || v.endIndex !== undefined),
    { message: 'Provide either sectionHeading or startIndex/endIndex (not both).' }
  ).refine(
    (v) => v.sectionHeading || (v.startIndex !== undefined && v.endIndex !== undefined),
    { message: 'startIndex and endIndex must be provided together.' }
  ),

  gdocs_delete_doc: z.object({
    documentId,
  }),
};

export const toolDescriptions = {
  gdocs_list_docs:
    'Search or list the creator\'s non-trashed Google Docs by title. Read-only. Returns documentId, title, url and modifiedTime.',
  gdocs_read_doc:
    'Read a Google Doc: title, clean plain text and paragraph/section index metadata (startIndex, endIndex, style). Read-only.',
  gdocs_create_doc:
    'Create a new Google Doc with formatted content and return { documentId, title, url }. Requires user approval.',
  gdocs_append_text:
    'Append or insert formatted text into an existing Google Doc (end, start, or after a section). Requires user approval.',
  gdocs_replace_text:
    'Replace matching text, or the whole body of a section (by heading), in an existing Google Doc. Requires user approval.',
  gdocs_delete_range:
    'Delete a section (by heading) or an explicit index range inside a Google Doc. Destructive; requires user approval.',
  gdocs_delete_doc:
    'Move a Google Doc to Google Drive Trash (recoverable for 30 days). Destructive; requires user approval.',
};

// ── Error normalization ────────────────────────────────────────────────────

/** Belt and braces: no Google token may ever leave in an error message. */
const redactTokens = (text) => text.replace(/\b(ya29\.|1\/\/)[\w.-]+/g, '[redacted]').replace(/Bearer\s+\S+/gi, 'Bearer [redacted]');

/**
 * Converts googleapis / gaxios / OAuth errors into a compact, secret-free shape.
 */
export function normalizeGoogleError(err) {
  const data = err?.response?.data;
  const oauthError = typeof data?.error === 'string' ? data.error : null;
  const apiError = data && typeof data.error === 'object' ? data.error : null;

  let status = Number(err?.response?.status || err?.status || (Number.isInteger(err?.code) ? err.code : 0)) || 0;
  if (!status && apiError?.code) status = Number(apiError.code) || 0;

  const reason =
    oauthError ||
    apiError?.errors?.[0]?.reason ||
    apiError?.status ||
    (typeof err?.code === 'string' ? err.code : null) ||
    null;

  let message =
    data?.error_description ||
    apiError?.message ||
    err?.message ||
    'Unknown Google API error';

  if (oauthError === 'invalid_grant' && !/invalid_grant/i.test(message)) {
    message = `invalid_grant: ${message}`;
  }

  if (!status) {
    if (oauthError) status = 401;
    else if (typeof err?.code === 'string' && /ETIMEDOUT|ECONNABORTED|ENOTFOUND|ECONNRESET/.test(err.code)) status = 504;
    else status = 500;
  }

  return { status, reason, message: redactTokens(String(message)).slice(0, 500) };
}

export class ToolInputError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
    this.reason = 'INVALID_ARGUMENT';
  }
}

// ── Handlers ───────────────────────────────────────────────────────────────

const escapeDriveQuery = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

async function fetchDocument(docs, id) {
  const res = await docs.documents.get({ documentId: id });
  return res.data;
}

/**
 * Read model of a document. Paragraphs are returned exactly (full text, empty
 * paragraphs included, in index order) until the character budget is reached, so
 * callers can resolve sections and ranges precisely. `truncated` flags a cut-off.
 */
function summarizeDocument(doc, maxChars = MAX_READ_CHARS) {
  const all = extractParagraphs(doc);
  const fullText = documentPlainText(all);

  const paragraphs = [];
  let budget = maxChars;
  for (const p of all) {
    if (paragraphs.length >= MAX_PARAGRAPH_META || p.text.length > budget) break;
    budget -= p.text.length;
    paragraphs.push({
      startIndex: p.startIndex,
      endIndex: p.endIndex,
      style: p.namedStyleType,
      headingLevel: p.headingLevel,
      bullet: p.bullet,
      inTable: p.inTable,
      text: p.text,
    });
  }

  const truncated = fullText.length > maxChars || paragraphs.length < all.length;
  return {
    documentId: doc.documentId,
    title: doc.title || 'Untitled document',
    url: DOC_URL(doc.documentId),
    bodyEndIndex: getBodyEndIndex(doc),
    characterCount: fullText.length,
    truncated,
    text: fullText.slice(0, maxChars),
    paragraphs,
  };
}

/**
 * Builds the handler map. `docs` and `drive` are googleapis clients (or mocks).
 *
 * @param {object} deps
 * @param {object} deps.docs   - google.docs({ version: 'v1' })
 * @param {object} deps.drive  - google.drive({ version: 'v3' })
 * @param {string} [deps.defaultFolderId] - GOOGLE_DRIVE_FOLDER_ID
 */
export function createGoogleDocsHandlers({ docs, drive, defaultFolderId = '' }) {
  const folder = defaultFolderId && /^[a-zA-Z0-9_-]{10,200}$/.test(defaultFolderId) ? defaultFolderId : '';

  return {
    async gdocs_list_docs({ query, limit = 10, scope = 'auto' }) {
      const base = [`mimeType='${GOOGLE_DOC_MIME}'`, 'trashed=false'];
      if (query) base.push(`name contains '${escapeDriveQuery(query)}'`);

      const run = async (inFolder) => {
        const q = inFolder ? [...base, `'${folder}' in parents`].join(' and ') : base.join(' and ');
        const res = await drive.files.list({
          q,
          pageSize: limit,
          orderBy: 'modifiedTime desc',
          fields: 'files(id,name,modifiedTime,webViewLink)',
          spaces: 'drive',
        });
        return res.data.files || [];
      };

      let usedScope = 'all';
      let files;
      if (folder && scope !== 'all') {
        // The folder may live in someone else's Drive: Google answers 404 for this user.
        files = await run(true).catch((err) => {
          if (scope === 'auto' && normalizeGoogleError(err).status === 404) return [];
          throw err;
        });
        usedScope = 'folder';
        if (files.length === 0 && scope === 'auto') {
          files = await run(false);
          usedScope = 'all';
        }
      } else {
        files = await run(false);
      }

      return {
        scope: usedScope,
        folderConfigured: Boolean(folder),
        count: files.length,
        documents: files.map((f) => ({
          documentId: f.id,
          title: f.name,
          url: f.webViewLink || DOC_URL(f.id),
          modifiedTime: f.modifiedTime || null,
        })),
      };
    },

    async gdocs_read_doc({ documentId: id, maxChars }) {
      const doc = await fetchDocument(docs, id);
      return summarizeDocument(doc, maxChars);
    },

    async gdocs_create_doc({ title, content, folderId: requestedFolder }) {
      const created = await docs.documents.create({ requestBody: { title } });
      const id = created.data.documentId;

      if (content && content.length) {
        const { requests } = buildFormattedInsert(content, 1);
        await docs.documents.batchUpdate({ documentId: id, requestBody: { requests } });
      }

      const targetFolder = requestedFolder || folder;
      let placedInFolder = null;
      let folderWarning = null;
      if (targetFolder) {
        try {
          const meta = await drive.files.get({ fileId: id, fields: 'parents' });
          const previousParents = (meta.data.parents || []).join(',');
          await drive.files.update({
            fileId: id,
            addParents: targetFolder,
            removeParents: previousParents || undefined,
            fields: 'id,parents',
          });
          placedInFolder = targetFolder;
        } catch (err) {
          // The doc exists and is usable; folder placement is best-effort.
          // A default folder this user cannot see is expected when several people use the app.
          const google = normalizeGoogleError(err);
          if (requestedFolder || google.status !== 404) {
            folderWarning = `Doc created but could not be moved into the Drive folder: ${google.message}`;
          }
        }
      }

      return {
        documentId: id,
        title,
        url: DOC_URL(id),
        placedInFolder,
        ...(folderWarning ? { warning: folderWarning } : {}),
        message: `Created Google Doc "${title}".`,
      };
    },

    async gdocs_append_text({ documentId: id, text, position = 'end', afterHeading }) {
      const doc = await fetchDocument(docs, id);
      const paragraphs = extractParagraphs(doc);
      const bodyEnd = getBodyEndIndex(doc);
      const isEmpty = documentPlainText(paragraphs).trim().length === 0;

      let insertIndex;
      let prefix = '';
      let trailingNewline = false;
      let anchorParagraph;

      if (afterHeading) {
        const section = findSection(paragraphs, afterHeading, bodyEnd);
        if (!section) throw new ToolInputError(`Section heading "${afterHeading}" was not found in the document.`);
        if (section.sectionEnd >= bodyEnd - 1) {
          insertIndex = bodyEnd - 1;
          prefix = '\n';
        } else {
          insertIndex = section.sectionEnd;
          trailingNewline = true;
        }
      } else if (position === 'start') {
        insertIndex = 1;
        trailingNewline = !isEmpty;
      } else {
        insertIndex = bodyEnd - 1;
        prefix = isEmpty ? '' : '\n';
      }

      anchorParagraph = paragraphs.find((p) => p.startIndex <= insertIndex && insertIndex < p.endIndex);
      const { requests } = buildFormattedInsert(text, insertIndex, {
        prefix,
        trailingNewline,
        clearBullets: Boolean(anchorParagraph?.bullet),
      });
      await docs.documents.batchUpdate({ documentId: id, requestBody: { requests } });

      return {
        documentId: id,
        title: doc.title,
        url: DOC_URL(id),
        insertedCharacters: text.length,
        location: afterHeading ? `after section "${afterHeading}"` : position,
        message: `Inserted ${text.length} characters into "${doc.title}".`,
      };
    },

    async gdocs_replace_text({ documentId: id, findText, sectionHeading, replaceText, matchCase = true }) {
      if (findText) {
        const res = await docs.documents.batchUpdate({
          documentId: id,
          requestBody: {
            requests: [{ replaceAllText: { containsText: { text: findText, matchCase }, replaceText } }],
          },
        });
        const occurrences = res.data?.replies?.[0]?.replaceAllText?.occurrencesChanged || 0;
        const doc = await fetchDocument(docs, id).catch(() => null);
        return {
          documentId: id,
          title: doc?.title || null,
          url: DOC_URL(id),
          occurrencesChanged: occurrences,
          message: occurrences
            ? `Replaced ${occurrences} occurrence(s) of the matched text.`
            : 'No matching text was found; the document was not changed.',
        };
      }

      const doc = await fetchDocument(docs, id);
      const paragraphs = extractParagraphs(doc);
      const bodyEnd = getBodyEndIndex(doc);
      const section = findSection(paragraphs, sectionHeading, bodyEnd);
      if (!section) throw new ToolInputError(`Section heading "${sectionHeading}" was not found in the document.`);

      const requests = [];
      const deleteStart = section.bodyStart;
      const deleteEnd = section.sectionEnd;
      if (deleteEnd > deleteStart) {
        requests.push({ deleteContentRange: { range: { startIndex: deleteStart, endIndex: deleteEnd } } });
      }

      // After deletion, the section body is empty; insert the replacement at bodyStart.
      const atDocEnd = section.sectionEnd >= bodyEnd - 1;
      let insertIndex = deleteStart;
      let prefix = '';
      let trailingNewline = !atDocEnd;
      if (deleteStart >= bodyEnd) {
        // Heading is the very last paragraph: append after it.
        insertIndex = bodyEnd - 1;
        prefix = '\n';
        trailingNewline = false;
      }

      const nextPara = paragraphs.find((p) => p.startIndex === section.sectionEnd);
      if (replaceText.length) {
        const { requests: insertReqs } = buildFormattedInsert(replaceText, insertIndex, {
          prefix,
          trailingNewline,
          clearBullets: Boolean(nextPara?.bullet),
        });
        requests.push(...insertReqs);
      }

      if (requests.length) {
        await docs.documents.batchUpdate({ documentId: id, requestBody: { requests } });
      }

      return {
        documentId: id,
        title: doc.title,
        url: DOC_URL(id),
        section: section.headingText,
        removedCharacters: Math.max(0, deleteEnd - deleteStart),
        insertedCharacters: replaceText.length,
        message: `Rewrote section "${section.headingText}" in "${doc.title}".`,
      };
    },

    async gdocs_delete_range({ documentId: id, sectionHeading, includeHeading = true, startIndex, endIndex, expectedText }) {
      const doc = await fetchDocument(docs, id);
      const paragraphs = extractParagraphs(doc);
      const bodyEnd = getBodyEndIndex(doc);

      let start;
      let end;
      let label;
      let resetStyleAt = null;

      if (sectionHeading) {
        const section = findSection(paragraphs, sectionHeading, bodyEnd);
        if (!section) throw new ToolInputError(`Section heading "${sectionHeading}" was not found in the document.`);
        start = includeHeading ? section.headingStart : section.bodyStart;
        end = section.sectionEnd;
        label = `section "${section.headingText}"`;
        // When a trailing heading is removed, its final newline survives as an
        // empty heading-styled paragraph; reset it to normal text.
        if (includeHeading && end >= bodyEnd - 1) resetStyleAt = start;
      } else {
        const problem = validateDeleteRange(startIndex, endIndex, bodyEnd);
        if (problem) throw new ToolInputError(problem);
        if (expectedText !== undefined) {
          const actual = textInRange(paragraphs, startIndex, endIndex);
          if (actual !== expectedText) {
            throw new ToolInputError('The document changed since this deletion was previewed; nothing was deleted. Re-run the request to get a fresh preview.');
          }
        }
        start = startIndex;
        end = endIndex;
        label = `range [${startIndex}, ${endIndex})`;
      }

      if (end <= start) {
        return {
          documentId: id,
          title: doc.title,
          url: DOC_URL(id),
          deletedCharacters: 0,
          message: `Nothing to delete in ${label}.`,
        };
      }

      const removed = textInRange(paragraphs, start, end);
      const requests = [{ deleteContentRange: { range: { startIndex: start, endIndex: end } } }];
      if (resetStyleAt !== null) {
        requests.push({
          updateParagraphStyle: {
            range: { startIndex: resetStyleAt, endIndex: resetStyleAt + 1 },
            paragraphStyle: { namedStyleType: 'NORMAL_TEXT' },
            fields: 'namedStyleType',
          },
        });
      }
      await docs.documents.batchUpdate({ documentId: id, requestBody: { requests } });

      return {
        documentId: id,
        title: doc.title,
        url: DOC_URL(id),
        deletedCharacters: removed.length,
        message: `Deleted ${label} (${removed.length} characters) from "${doc.title}".`,
      };
    },

    async gdocs_delete_doc({ documentId: id }) {
      const res = await drive.files.update({
        fileId: id,
        requestBody: { trashed: true },
        fields: 'id,name,trashed',
      });
      const title = res.data?.name || null;
      return {
        documentId: id,
        title,
        url: DOC_URL(id),
        trashed: true,
        message: `Moved "${title || id}" to Google Drive Trash. It can be restored from Trash for 30 days.`,
      };
    },
  };
}

/**
 * Validates arguments and runs a handler, returning an MCP CallToolResult.
 * Errors never throw out of here: they become `isError: true` results with a
 * JSON body `{ error: { status, reason, message } }` the client can classify.
 */
export async function runDocsTool(handlers, name, rawArgs) {
  const schema = toolInputSchemas[name];
  const handler = handlers[name];
  if (!schema || !handler) {
    return toolError({ status: 404, reason: 'UNKNOWN_TOOL', message: `Unknown tool: ${name}` });
  }

  const parsed = schema.safeParse(rawArgs ?? {});
  if (!parsed.success) {
    const message = parsed.error.issues.map((i) => `${i.path.join('.') || 'args'}: ${i.message}`).join('; ');
    return toolError({ status: 400, reason: 'INVALID_ARGUMENT', message });
  }

  try {
    const result = await handler(parsed.data);
    return { content: [{ type: 'text', text: JSON.stringify(result) }] };
  } catch (err) {
    if (err instanceof ToolInputError) {
      return toolError({ status: 400, reason: err.reason, message: err.message });
    }
    return toolError(normalizeGoogleError(err));
  }
}

export function toolError(error) {
  return { isError: true, content: [{ type: 'text', text: JSON.stringify({ error }) }] };
}
