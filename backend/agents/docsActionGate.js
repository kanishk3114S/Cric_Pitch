// agents/docsActionGate.js
// The mandatory "ask before changing Google Docs" gate.
//
// Mutating gdocs_* calls proposed by an agent are never executed inside the agent
// loop. This module resolves them into concrete, validated actions with exact
// human-readable previews, stores them behind a single-use confirmation token,
// and executes them only when POST /api/v1/agent/confirm-action approves.

import {
  toolInputSchemas,
  MUTATING_DOC_TOOLS,
  READ_ONLY_DOC_TOOLS,
} from '../mcp/googleDocsTools.js';
import {
  findSection,
  textInRange,
  validateDeleteRange,
  markdownToPlainText,
} from '../mcp/docStructure.js';
import { callDocsTool, WRITE_TOOL_TIMEOUT_MS } from '../mcp/mcpClient.js';
import {
  savePendingActions,
  peekPendingActions,
  takePendingActions,
  restorePendingActions,
} from './confirmationStore.js';
import { AppError } from '../utils/AppError.js';

export { MUTATING_DOC_TOOLS, READ_ONLY_DOC_TOOLS };

export const OPERATION_TYPES = Object.freeze({
  gdocs_create_doc: 'CREATE',
  gdocs_append_text: 'APPEND',
  gdocs_replace_text: 'UPDATE',
  gdocs_delete_range: 'DELETE_CONTENT',
  gdocs_delete_doc: 'DELETE_DOC',
});

/** Which argument holds the text to write, per tool. */
const CONTENT_FIELD = {
  gdocs_create_doc: 'content',
  gdocs_append_text: 'text',
  gdocs_replace_text: 'replaceText',
};

const PREVIEW_LIMIT = 20000;
const LARGE_OVERWRITE_RATIO = 0.5;

export const isMutatingDocsTool = (name) => MUTATING_DOC_TOOLS.includes(name);

const clip = (s, n = PREVIEW_LIMIT) => {
  const text = String(s ?? '');
  return text.length > n ? { text: `${text.slice(0, n)}\n…`, truncated: true } : { text, truncated: false };
};

/**
 * Adds the agent-only `insertGeneratedOutput` flag to the write tools' Gemini
 * declarations and makes their content argument optional, so the agent can ask
 * the system to insert the final dossier/script verbatim instead of re-typing it.
 */
export function augmentDocsDeclarationsForAgent(declarations, outputLabel) {
  return declarations.map((decl) => {
    const field = CONTENT_FIELD[decl.name];
    if (!field) return decl;
    const parameters = structuredClone(decl.parameters || { type: 'OBJECT', properties: {} });
    parameters.properties = parameters.properties || {};
    parameters.properties.insertGeneratedOutput = {
      type: 'BOOLEAN',
      description: `Set true to fill "${field}" with the full final ${outputLabel} produced in this run. Always use this when the user wants the ${outputLabel} saved, and leave "${field}" empty: never write a title or summary in its place.`,
    };
    if (Array.isArray(parameters.required)) {
      parameters.required = parameters.required.filter((r) => r !== field);
      if (!parameters.required.length) delete parameters.required;
    }
    return { ...decl, parameters };
  });
}

/**
 * When the user explicitly asked to save the generated output into a new doc but the
 * model never queued a create/append, queue the create on the user's behalf. It still
 * goes through the same preview + approval gate as any agent-proposed change.
 *
 * @returns {{ queued: Array<{name:string,args:object}>, autoQueued: boolean }}
 */
export function withGeneratedSaveFallback({ queued = [], generatedMarkdown, wantsNewDoc, docsAvailable }) {
  const alreadySaving = queued.some((q) => q?.name === 'gdocs_create_doc' || q?.name === 'gdocs_append_text');
  if (!wantsNewDoc || !generatedMarkdown || !docsAvailable || alreadySaving) {
    return { queued, autoQueued: false };
  }
  return {
    queued: [...queued, { name: 'gdocs_create_doc', args: { insertGeneratedOutput: true } }],
    autoQueued: true,
  };
}

// gdocs_create_doc content shorter than this is treated as a placeholder when a
// dossier/script was generated in the same run.
const STUB_CONTENT_MAX_CHARS = 600;

function notFound(err) {
  return Number(err?.statusCode || err?.status || err?.response?.status) === 404;
}

/**
 * Builds the preview for one validated action. May read the target document
 * (read-only) to show exactly what will be changed or removed.
 * Returns { action } or { skip: notice }.
 */
async function buildActionPreview(toolName, args, readDoc) {
  const operationType = OPERATION_TYPES[toolName];

  if (toolName === 'gdocs_create_doc') {
    const content = clip(markdownToPlainText(args.content));
    return {
      action: {
        toolName,
        operationType,
        isDestructive: false,
        documentId: null,
        targetDocTitle: args.title,
        args,
        preview: {
          summary: `Create a new Google Doc titled “${args.title}”.`,
          location: args.folderId ? 'Configured Drive folder' : 'Google Drive (CricPitch folder if configured)',
          contentToWrite: content.text,
          charCountWrite: args.content.length,
          truncated: content.truncated,
        },
      },
    };
  }

  let doc = null;
  let readWarning = null;
  try {
    doc = await readDoc(args.documentId);
  } catch (err) {
    if (notFound(err)) {
      return { skip: `Skipped ${operationType} on document ${args.documentId}: it was not found, or CricScript did not create it and cannot open it.` };
    }
    // Keep the action; the user can still decide, but warn that the preview is partial.
    readWarning = `Could not load the current document to build a full preview (${String(err?.message || err).slice(0, 160)}).`;
  }

  const title = doc?.title || args.documentId;
  const paragraphs = doc?.paragraphs || [];
  const bodyEnd = doc?.bodyEndIndex || 1;
  const docChars = doc?.characterCount || 0;
  const base = {
    toolName,
    operationType,
    documentId: args.documentId,
    targetDocTitle: title,
    args,
  };

  if (toolName === 'gdocs_append_text') {
    const content = clip(markdownToPlainText(args.text));
    const where = args.afterHeading
      ? `End of section “${args.afterHeading}”`
      : args.position === 'start' ? 'Start of document' : 'End of document';
    if (doc && args.afterHeading && !findSection(paragraphs, args.afterHeading, bodyEnd)) {
      return { skip: `Skipped APPEND to “${title}”: section “${args.afterHeading}” was not found.` };
    }
    return {
      action: {
        ...base,
        isDestructive: false,
        preview: {
          summary: `Insert ${args.text.length.toLocaleString()} characters into “${title}”.`,
          location: where,
          contentToWrite: content.text,
          charCountWrite: args.text.length,
          truncated: content.truncated,
          ...(readWarning ? { warning: readWarning } : {}),
        },
      },
    };
  }

  if (toolName === 'gdocs_replace_text') {
    const added = clip(args.sectionHeading ? markdownToPlainText(args.replaceText) : args.replaceText);
    let removedText = '';
    let occurrences = null;
    let location;

    if (args.sectionHeading) {
      if (doc) {
        const section = findSection(paragraphs, args.sectionHeading, bodyEnd);
        if (!section) {
          return { skip: `Skipped UPDATE of “${title}”: section “${args.sectionHeading}” was not found.` };
        }
        removedText = textInRange(paragraphs, section.bodyStart, section.sectionEnd);
        location = `Body of section “${section.headingText}”`;
      } else {
        location = `Body of section “${args.sectionHeading}”`;
      }
    } else {
      const matchCase = args.matchCase !== false;
      if (doc) {
        const hay = matchCase ? doc.text : doc.text.toLowerCase();
        const needle = matchCase ? args.findText : args.findText.toLowerCase();
        occurrences = 0;
        for (let i = hay.indexOf(needle); i !== -1; i = hay.indexOf(needle, i + needle.length)) occurrences++;
        if (occurrences === 0) {
          return { skip: `Skipped UPDATE of “${title}”: the text to replace was not found in the document.` };
        }
      }
      removedText = args.findText;
      location = occurrences === null ? 'Every occurrence of the matched text' : `${occurrences} occurrence(s) of the matched text`;
    }

    const removedTotal = occurrences ? removedText.length * occurrences : removedText.length;
    const largeOverwrite = docChars > 0 && removedTotal > docChars * LARGE_OVERWRITE_RATIO;
    const removed = clip(removedText);
    return {
      action: {
        ...base,
        isDestructive: largeOverwrite,
        preview: {
          summary: `Update “${title}”: replace ${args.sectionHeading ? 'a section' : 'matching text'}${largeOverwrite ? ' (overwrites more than half of the document)' : ''}.`,
          location,
          contentToRemove: removed.text,
          contentToWrite: added.text,
          occurrences,
          charCountRemove: removedTotal,
          charCountWrite: args.replaceText.length,
          truncated: removed.truncated || added.truncated,
          ...(readWarning ? { warning: readWarning } : {}),
        },
      },
    };
  }

  if (toolName === 'gdocs_delete_range') {
    let removedText = '';
    let location;
    if (args.sectionHeading) {
      if (doc) {
        const section = findSection(paragraphs, args.sectionHeading, bodyEnd);
        if (!section) {
          return { skip: `Skipped DELETE in “${title}”: section “${args.sectionHeading}” was not found.` };
        }
        const start = args.includeHeading === false ? section.bodyStart : section.headingStart;
        removedText = textInRange(paragraphs, start, section.sectionEnd);
        location = `Section “${section.headingText}”${args.includeHeading === false ? ' (heading kept)' : ' (including heading)'}`;
      } else {
        location = `Section “${args.sectionHeading}”`;
      }
    } else {
      location = `Characters ${args.startIndex}–${args.endIndex}`;
      if (doc) {
        const problem = validateDeleteRange(args.startIndex, args.endIndex, bodyEnd);
        if (problem) return { skip: `Skipped DELETE in “${title}”: ${problem}` };
        removedText = textInRange(paragraphs, args.startIndex, args.endIndex);
        if (args.expectedText !== undefined && args.expectedText !== removedText) {
          return { skip: `Skipped DELETE in “${title}”: the proposed range does not match the document's current text.` };
        }
        // Pin the exact text so the server refuses if the doc changes before approval.
        args.expectedText = removedText;
      }
    }
    const removed = clip(removedText);
    return {
      action: {
        ...base,
        isDestructive: true,
        preview: {
          summary: `Delete content from “${title}”.`,
          location,
          contentToRemove: removed.text,
          charCountRemove: removedText.length,
          truncated: removed.truncated,
          ...(readWarning ? { warning: readWarning } : {}),
        },
      },
    };
  }

  // gdocs_delete_doc
  const excerpt = clip(doc?.text || '', 3000);
  return {
    action: {
      ...base,
      isDestructive: true,
      preview: {
        summary: `Move “${title}” to Google Drive Trash.`,
        location: 'Entire document (restorable from Drive Trash for 30 days)',
        contentToRemove: excerpt.text,
        charCountRemove: docChars,
        truncated: excerpt.truncated || docChars > 3000,
        ...(readWarning ? { warning: readWarning } : {}),
      },
    },
  };
}

/**
 * Resolves queued agent mutations into validated actions with previews.
 *
 * @param {object} params
 * @param {Array<{name:string,args:object}>} params.queued
 * @param {string|null} params.generatedMarkdown - rendered final dossier/script (or null)
 * @param {string} params.outputLabel - 'research dossier' | 'script'
 * @param {string} params.defaultTitle
 * @param {{ accessToken: string }|null} [params.docsAuth] - the requesting user's credentials
 * @param {(documentId: string) => Promise<object>} [params.readDoc]
 * @returns {Promise<{ actions: object[], notices: string[] }>}
 */
export async function resolvePendingActions({
  queued,
  generatedMarkdown,
  outputLabel,
  defaultTitle,
  saveGeneratedRequested = false,
  docsAuth = null,
  readDoc = (documentId) => callDocsTool('gdocs_read_doc', { documentId }, { auth: docsAuth }),
}) {
  const actions = [];
  const notices = [];
  // The user explicitly asked for the generated dossier/script to be saved: the first
  // create/append must carry exactly that output, not a model-written rewrite of it.
  let generatedSaveClaimed = false;

  for (const item of queued || []) {
    const toolName = item?.name;
    if (!isMutatingDocsTool(toolName)) continue;

    const args = structuredClone(item.args || {});
    const wantsGenerated = args.insertGeneratedOutput === true;
    delete args.insertGeneratedOutput;

    const field = CONTENT_FIELD[toolName];
    const usesContent = field && !(toolName === 'gdocs_replace_text' && args.findText);
    let substitutedStub = false;
    if (usesContent) {
      const missing = typeof args[field] !== 'string' || args[field].trim() === '';
      // Models sometimes create the doc with only a title line instead of setting
      // insertGeneratedOutput. A new doc in a run that produced the output is meant
      // to hold it, so a short stub is replaced (and the preview says so).
      const rewrite =
        !missing &&
        !wantsGenerated &&
        Boolean(generatedMarkdown) &&
        (toolName === 'gdocs_create_doc' || toolName === 'gdocs_append_text') &&
        ((saveGeneratedRequested && !generatedSaveClaimed) ||
          (toolName === 'gdocs_create_doc' && args[field].trim().length < STUB_CONTENT_MAX_CHARS));
      if (wantsGenerated || missing || rewrite) {
        if (generatedMarkdown) {
          args[field] = generatedMarkdown;
          substitutedStub = rewrite;
          generatedSaveClaimed = true;
        } else if (missing) {
          notices.push(`Skipped ${OPERATION_TYPES[toolName]}: no ${outputLabel} was generated to write into Google Docs.`);
          continue;
        }
      }
    }
    if (toolName === 'gdocs_create_doc' && (typeof args.title !== 'string' || !args.title.trim())) {
      args.title = defaultTitle;
    }

    const parsed = toolInputSchemas[toolName].safeParse(args);
    if (!parsed.success) {
      const why = parsed.error.issues.map((i) => `${i.path.join('.') || 'args'}: ${i.message}`).join('; ');
      notices.push(`Skipped ${OPERATION_TYPES[toolName]}: invalid arguments (${why}).`);
      continue;
    }

    const { action, skip } = await buildActionPreview(toolName, parsed.data, readDoc);
    if (skip) {
      notices.push(skip);
      continue;
    }
    if (substitutedStub) {
      action.preview.warning = `The agent's own draft was replaced with the full ${outputLabel} generated in this run.`;
    }
    actions.push(action);
  }

  return { actions, notices };
}

/** Public (frontend-facing) shape of the head of a pending queue. */
export function toPendingConfirmation(token, expiresAt, actions) {
  const head = actions[0];
  return {
    confirmationToken: token,
    expiresAt: new Date(expiresAt).toISOString(),
    toolName: head.toolName,
    operationType: head.operationType,
    isDestructive: head.isDestructive,
    targetDocTitle: head.targetDocTitle,
    documentId: head.documentId,
    preview: head.preview,
    queueLength: actions.length,
    remainingAfterThis: actions.length - 1,
  };
}

/**
 * Resolves, stores, and returns the pendingConfirmation payload for an agent run.
 * @returns {Promise<{ pendingConfirmation: object|null, notices: string[] }>}
 */
export async function createPendingConfirmation({ queued, generatedMarkdown, outputLabel, defaultTitle, state, ownerSub, docsAuth = null, readDoc, saveGeneratedRequested = false }) {
  if (!queued?.length) return { pendingConfirmation: null, notices: [] };
  const { actions, notices } = await resolvePendingActions({ queued, generatedMarkdown, outputLabel, defaultTitle, docsAuth, readDoc, saveGeneratedRequested });
  if (!actions.length) return { pendingConfirmation: null, notices };
  const { token, expiresAt } = savePendingActions({ actions, state, ownerSub });
  return { pendingConfirmation: toPendingConfirmation(token, expiresAt, actions), notices };
}

/**
 * Approves or rejects the head action of a pending queue.
 * Approve → executes the MCP tool call. Reject → discards it untouched.
 * Remaining queued actions (if any) are re-issued under a fresh token.
 *
 * @param {object} params
 * @param {string} params.token
 * @param {boolean} params.approved
 * @param {{ sub: string }} params.user - signed-in user; must own the pending change
 * @param {{ accessToken: string }|null} [params.docsAuth] - that user's Google credentials
 * @param {Function} [params.callTool] - injected for tests
 */
export async function resolveConfirmation({ token, approved, user, docsAuth = null, callTool = callDocsTool }) {
  // Ownership is checked before the token is consumed, so a stranger holding a leaked
  // token can neither run the change nor destroy it. No await between peek and take.
  const pending = peekPendingActions(token);
  if (pending && pending.ownerSub !== user?.sub) {
    throw new AppError('This Google Docs change belongs to a different account.', 403, { code: 'CONFIRMATION_FORBIDDEN' });
  }
  const entry = takePendingActions(token);
  if (!entry) {
    const err = new AppError('This Google Docs confirmation has expired or was already used. Re-run your prompt to get a fresh preview.', 404);
    err.code = 'CONFIRMATION_NOT_FOUND';
    throw err;
  }

  const [head, ...rest] = entry.actions;
  const issueNext = () => {
    if (!rest.length) return null;
    const { token: nextToken, expiresAt } = savePendingActions({ actions: rest, state: entry.state, ownerSub: entry.ownerSub });
    return toPendingConfirmation(nextToken, expiresAt, rest);
  };

  if (!approved) {
    return {
      executed: false,
      toolName: head.toolName,
      operationType: head.operationType,
      targetDocTitle: head.targetDocTitle,
      message: `Skipped: “${head.targetDocTitle}” was not changed in Google Docs.`,
      nextConfirmation: issueNext(),
    };
  }

  let result;
  try {
    result = await callTool(head.toolName, head.args, { timeoutMs: WRITE_TOOL_TIMEOUT_MS, auth: docsAuth });
  } catch (err) {
    // Nothing was changed (Docs batchUpdate is atomic): let the user retry or skip.
    restorePendingActions(token, entry);
    err.confirmationRestored = true;
    throw err;
  }

  const isTrash = head.operationType === 'DELETE_DOC';
  return {
    executed: true,
    toolName: head.toolName,
    operationType: head.operationType,
    documentId: result?.documentId || head.documentId,
    title: result?.title || head.targetDocTitle,
    docUrl: isTrash ? null : result?.url || null,
    message: result?.message || 'Google Docs updated.',
    ...(result?.warning ? { warning: result.warning } : {}),
    nextConfirmation: issueNext(),
  };
}
