// agents/docsAgentTools.js
// Adapts the shared MCP client's Google Docs tools into AgentTool entries for the
// agentic loop. Read tools execute through MCP; mutating tools are flagged so the
// loop queues them for the confirmation gate instead of executing them.

import { hasLimitedDriveAccess } from '../services/googleAuth.service.js';
import {
  isGoogleDocsConfigured,
  getDocsFunctionDeclarations,
  callDocsTool,
} from '../mcp/mcpClient.js';
import { augmentDocsDeclarationsForAgent, isMutatingDocsTool } from './docsActionGate.js';

const MODEL_DOC_TEXT_LIMIT = 12000;

/** Condenses a gdocs_read_doc result for the model (headings + indices + clipped text). */
export function condenseReadDocForModel(doc) {
  if (!doc || typeof doc !== 'object') return doc;
  const structure = (doc.paragraphs || [])
    .filter((p) => p.text && p.text.trim())
    .filter((p) => p.headingLevel !== null && p.headingLevel !== undefined)
    .slice(0, 80)
    .map((p) => ({ startIndex: p.startIndex, endIndex: p.endIndex, style: p.style, text: p.text.replace(/\n$/, '').slice(0, 160) }));
  const text = String(doc.text || '');
  return {
    documentId: doc.documentId,
    title: doc.title,
    url: doc.url,
    characterCount: doc.characterCount,
    headings: structure,
    text: text.length > MODEL_DOC_TEXT_LIMIT ? `${text.slice(0, MODEL_DOC_TEXT_LIMIT)}\n…[truncated]` : text,
  };
}

const describeDocsCall = (name, args) => {
  switch (name) {
    case 'gdocs_list_docs': return `Search Google Docs${args.query ? ` for "${args.query}"` : ''}`;
    case 'gdocs_read_doc': return `Read Google Doc ${args.documentId || ''}`.trim();
    case 'gdocs_create_doc': return `Propose new doc "${args.title || 'Untitled'}"`;
    case 'gdocs_append_text': return 'Propose appending text to a doc';
    case 'gdocs_replace_text': return `Propose updating ${args.sectionHeading ? `section "${args.sectionHeading}"` : 'matched text'}`;
    case 'gdocs_delete_range': return `Propose deleting ${args.sectionHeading ? `section "${args.sectionHeading}"` : 'a text range'}`;
    case 'gdocs_delete_doc': return 'Propose moving a doc to Trash';
    default: return name;
  }
};

const LIMITED_ACCESS_NOTE =
  'Only docs that CricScript created are visible. If the creator refers to a doc that is not listed, say CricScript can only open docs it created and suggest pasting the text into the brief.';

/**
 * @param {object} params
 * @param {string} params.outputLabel - 'research dossier' | 'script'
 * @param {{ accessToken: string }|null} params.docsAuth - the requesting user's credentials.
 *   Captured in the execute() closures only: never part of a declaration or prompt.
 * @returns {Promise<{ tools: Record<string, object>, available: boolean, notice: string|null }>}
 */
export async function buildDocsAgentTools({ outputLabel, docsAuth = null }) {
  if (!isGoogleDocsConfigured()) {
    return {
      tools: {},
      available: false,
      notice: 'Google Docs integration is not configured on the server, so no Google Docs actions were taken. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to backend/.env to enable it.',
    };
  }
  if (!docsAuth?.accessToken) {
    return {
      tools: {},
      available: false,
      notice: 'Google Docs is not connected for your account, so no Google Docs actions were taken. Choose "Grant Docs Access" to connect it.',
    };
  }

  let declarations;
  try {
    declarations = augmentDocsDeclarationsForAgent(await getDocsFunctionDeclarations(), outputLabel);
  } catch (err) {
    return {
      tools: {},
      available: false,
      notice: `Google Docs MCP server is unavailable right now (${String(err?.message || err).slice(0, 160)}). Your ${outputLabel} was generated without Google Docs actions.`,
    };
  }

  const tools = {};
  for (const base of declarations) {
    const name = base.name;
    const declaration = name === 'gdocs_list_docs' && hasLimitedDriveAccess()
      ? { ...base, description: `${base.description} ${LIMITED_ACCESS_NOTE}` }
      : base;
    const mutating = isMutatingDocsTool(name);
    tools[name] = {
      declaration,
      kind: mutating ? 'mcp-write' : 'mcp-read',
      mutating,
      describe: (args) => describeDocsCall(name, args),
      ...(mutating
        ? {}
        : {
            execute: (args) => callDocsTool(name, args, { auth: docsAuth }),
            toModel: name === 'gdocs_read_doc' ? condenseReadDocForModel : undefined,
          }),
    };
  }

  return { tools, available: true, notice: null };
}

/** Collects successful gdocs_read_doc results from a loop run (for grounding context). */
export function collectReadDocuments(toolResults, limit = 3) {
  const seen = new Set();
  const docs = [];
  for (const r of toolResults || []) {
    if (r.name !== 'gdocs_read_doc' || r.error || !r.result?.documentId) continue;
    if (seen.has(r.result.documentId)) continue;
    seen.add(r.result.documentId);
    docs.push({
      documentId: r.result.documentId,
      title: r.result.title,
      url: r.result.url,
      text: String(r.result.text || '').slice(0, MODEL_DOC_TEXT_LIMIT),
    });
    if (docs.length >= limit) break;
  }
  return docs;
}
