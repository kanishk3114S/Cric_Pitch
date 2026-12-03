#!/usr/bin/env node
// mcp/googleDocsServer.js
// CricPitch Google Docs + Drive MCP server — stdio entry point.
//
// Spawned by backend/mcp/mcpClient.js. Authenticates to the creator's own Google
// account with an OAuth2 refresh token and serves 7 validated gdocs_* tools.
// Can also be run standalone for inspection:  node backend/mcp/googleDocsServer.js
//
// NOTE: stdout is reserved for JSON-RPC frames; all logging goes to stderr.

import './stdioSafeConsole.js';
import { google } from 'googleapis';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { getSanitizedKey } from '../utils/env.js';
import { createGoogleDocsHandlers } from './googleDocsTools.js';
import { buildGoogleDocsMcpServer } from './googleDocsMcpServer.js';

function createGoogleClients() {
  const clientId = getSanitizedKey('GOOGLE_CLIENT_ID');
  const clientSecret = getSanitizedKey('GOOGLE_CLIENT_SECRET');
  const refreshToken = getSanitizedKey('GOOGLE_REFRESH_TOKEN');

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Google OAuth credentials missing: set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_REFRESH_TOKEN in backend/.env');
  }

  const auth = new google.auth.OAuth2(clientId, clientSecret);
  auth.setCredentials({ refresh_token: refreshToken });

  return {
    docs: google.docs({ version: 'v1', auth, timeout: 30000 }),
    drive: google.drive({ version: 'v3', auth, timeout: 30000 }),
  };
}

async function main() {
  const { docs, drive } = createGoogleClients();
  const handlers = createGoogleDocsHandlers({
    docs,
    drive,
    defaultFolderId: getSanitizedKey('GOOGLE_DRIVE_FOLDER_ID'),
  });

  const server = buildGoogleDocsMcpServer(handlers);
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
