// mcp/googleDocsMcpServer.js
// Side-effect-free factory for the CricPitch Google Docs MCP server.
// The stdio entry point (googleDocsServer.js) and the tests both use this, so the
// exact same tool registration is exercised in production and in test.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  runDocsTool,
  toolInputSchemas,
  toolDescriptions,
  toolError,
  READ_ONLY_DOC_TOOLS,
  MUTATING_DOC_TOOLS,
} from './googleDocsTools.js';

/** MCP request `_meta` key carrying the calling user's credentials. */
export const DOCS_AUTH_META_KEY = 'cricpitch/google-auth';

export const SERVER_INFO = { name: 'cricpitch-google-docs', version: '1.0.0' };

/**
 * Builds an McpServer with all 7 gdocs_* tools.
 *
 * The user's access token arrives in the request's `_meta`, a side channel set by the
 * trusted backend. It is not in any inputSchema, so the model can neither see nor set it.
 *
 * @param {object|((auth: { accessToken: string }|null) => object)} handlersOrFactory
 *   Fixed handlers (tests), or a factory called for EVERY tool call so that concurrent
 *   calls from different users never share a Google client.
 */
export function buildGoogleDocsMcpServer(handlersOrFactory) {
  const handlersFor = typeof handlersOrFactory === 'function' ? handlersOrFactory : () => handlersOrFactory;
  const server = new McpServer(SERVER_INFO);

  for (const name of [...READ_ONLY_DOC_TOOLS, ...MUTATING_DOC_TOOLS]) {
    const isMutating = MUTATING_DOC_TOOLS.includes(name);
    server.registerTool(
      name,
      {
        description: toolDescriptions[name],
        inputSchema: toolInputSchemas[name],
        annotations: {
          readOnlyHint: !isMutating,
          destructiveHint: name === 'gdocs_delete_range' || name === 'gdocs_delete_doc',
          idempotentHint: !isMutating,
          openWorldHint: true,
        },
      },
      async (args, extra) => {
        const auth = extra?._meta?.[DOCS_AUTH_META_KEY] ?? null;
        const handlers = handlersFor(auth);
        if (!handlers) {
          return toolError({ status: 403, reason: 'GOOGLE_DOCS_AUTH_REQUIRED', message: 'No Google Docs credentials were supplied for this user.' });
        }
        return runDocsTool(handlers, name, args);
      }
    );
  }

  return server;
}
