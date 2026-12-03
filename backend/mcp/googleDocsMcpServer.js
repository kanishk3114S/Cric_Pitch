// mcp/googleDocsMcpServer.js
// Side-effect-free factory for the CricPitch Google Docs MCP server.
// The stdio entry point (googleDocsServer.js) and the tests both use this, so the
// exact same tool registration is exercised in production and in test.

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import {
  runDocsTool,
  toolInputSchemas,
  toolDescriptions,
  READ_ONLY_DOC_TOOLS,
  MUTATING_DOC_TOOLS,
} from './googleDocsTools.js';

export const SERVER_INFO = { name: 'cricpitch-google-docs', version: '1.0.0' };

/**
 * Builds an McpServer with all 7 gdocs_* tools registered against `handlers`.
 * @param {object} handlers - from createGoogleDocsHandlers()
 */
export function buildGoogleDocsMcpServer(handlers) {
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
      async (args) => runDocsTool(handlers, name, args)
    );
  }

  return server;
}
