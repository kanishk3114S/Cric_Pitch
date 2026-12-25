#!/usr/bin/env node
// mcp/googleDocsServer.js
// CricPitch Google Docs + Drive MCP server — stdio entry point.
//
// Spawned by backend/mcp/mcpClient.js and serves 7 validated gdocs_* tools. It holds no
// credentials of its own: each call brings the signed-in user's access token in `_meta`,
// and gets a fresh Google client that is discarded afterwards.
//
// NOTE: stdout is reserved for JSON-RPC frames; all logging goes to stderr.
// NOTE: does not import utils/env.js, which would load every .env secret into this process.

import './stdioSafeConsole.js';
import { google } from 'googleapis';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createGoogleDocsHandlers } from './googleDocsTools.js';
import { buildGoogleDocsMcpServer } from './googleDocsMcpServer.js';

function createUserHandlers(credentials) {
  if (!credentials?.accessToken) return null;
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: credentials.accessToken });
  return createGoogleDocsHandlers({
    docs: google.docs({ version: 'v1', auth, timeout: 30000 }),
    drive: google.drive({ version: 'v3', auth, timeout: 30000 }),
    defaultFolderId: process.env.GOOGLE_DRIVE_FOLDER_ID || '',
  });
}

async function main() {
  const server = buildGoogleDocsMcpServer(createUserHandlers);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[gdocs-mcp] Google Docs MCP server ready on stdio (7 tools).');

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    try { await server.close(); } catch { /* already closed */ }
    process.exit(0);
  };

  // Exit when the parent closes our stdin (backend shutdown or crash) or signals us.
  process.stdin.on('end', shutdown);
  process.stdin.on('close', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error(`[gdocs-mcp] Fatal: ${err.message}`);
  process.exit(1);
});
