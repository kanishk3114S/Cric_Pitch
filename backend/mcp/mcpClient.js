// mcp/mcpClient.js
// Shared, lazily-connected MCP client for the Google Docs + Drive MCP server.
//
// - One singleton connection per backend process, created on first use.
// - Spawns backend/mcp/googleDocsServer.js over stdio with ONLY the Google OAuth
//   variables it needs (never the Gemini / Tavily / Pinecone keys).
// - Degrades gracefully: when OAuth env vars are absent, Docs tools are simply
//   unavailable and every non-Docs workflow keeps working.
// - Auto-resets after a transport failure so the next call reconnects.

import path from 'path';
import { fileURLToPath } from 'url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { getSanitizedKey } from '../utils/env.js';
import { mcpToolsToFunctionDeclarations } from './schemaConverter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER_ENTRY = path.join(__dirname, 'googleDocsServer.js');

const CONNECT_TIMEOUT_MS = 20000;
const LIST_TIMEOUT_MS = 15000;
export const READ_TOOL_TIMEOUT_MS = 30000;
export const WRITE_TOOL_TIMEOUT_MS = 40000;

const REQUIRED_ENV = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'GOOGLE_REFRESH_TOKEN'];

let clientPromise = null;
let activeClient = null;
let cachedTools = null;
let transportFactoryOverride = null;

/**
 * Error thrown when a Docs MCP tool call fails. Carries classification hints
 * (`statusCode`, `reason`, `provider`) for middleware/errorClassifier.js.
 */
export class DocsToolError extends Error {
  constructor(message, { statusCode = 500, reason = null, toolName = null } = {}) {
    super(message);
    this.name = 'DocsToolError';
    this.statusCode = statusCode;
    this.status = statusCode;
    this.reason = reason;
    this.toolName = toolName;
    this.provider = 'google';
  }
}

/** True when all three OAuth variables are present (values are never exposed). */
export function isGoogleDocsConfigured() {
  return REQUIRED_ENV.every((k) => Boolean(getSanitizedKey(k)));
}

/** Readiness label used by GET /api/v1/ready. */
export function getGoogleDocsStatus() {
  return isGoogleDocsConfigured() ? 'configured' : 'missing_optional';
}

function notConfiguredError() {
  const err = new DocsToolError(
    'Google Docs integration is not configured on the server (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN).',
    { statusCode: 503, reason: 'GOOGLE_DOCS_NOT_CONFIGURED' }
  );
  err.code = 'GOOGLE_DOCS_NOT_CONFIGURED';
  return err;
}

function createDefaultTransport() {
  const env = {};
  for (const key of [...REQUIRED_ENV, 'GOOGLE_DRIVE_FOLDER_ID']) {
    const value = getSanitizedKey(key);
    if (value) env[key] = value;
  }
  // Keep test/production mode consistent inside the child.
  if (process.env.NODE_ENV) env.NODE_ENV = process.env.NODE_ENV;

  return new StdioClientTransport({
    command: process.execPath,
    args: [SERVER_ENTRY],
    env,
    stderr: 'inherit',
  });
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new DocsToolError(`${label} timed out after ${Math.round(ms / 1000)}s`, { statusCode: 504, reason: 'TIMEOUT' });
      reject(err);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function resetConnection() {
  clientPromise = null;
  activeClient = null;
  cachedTools = null;
}

/**
 * Returns the connected singleton MCP client, connecting on first use.
 */
export async function getMcpClient() {
  if (!transportFactoryOverride && !isGoogleDocsConfigured()) throw notConfiguredError();

  if (!clientPromise) {
    clientPromise = (async () => {
      const client = new Client({ name: 'cricpitch-backend', version: '1.0.0' });
      const transport = transportFactoryOverride ? transportFactoryOverride() : createDefaultTransport();

      client.onclose = () => {
        if (activeClient === client) resetConnection();
      };
      client.onerror = (err) => {
        if (process.env.NODE_ENV !== 'test') {
          console.warn(`[MCP] Google Docs MCP transport error: ${err?.message || err}`);
        }
      };

      await withTimeout(client.connect(transport), CONNECT_TIMEOUT_MS, 'Google Docs MCP connection');
      activeClient = client;
      if (process.env.NODE_ENV !== 'test') {
        console.log('🔌 [MCP] Connected to Google Docs MCP server.');
      }
      return client;
    })().catch((err) => {
      resetConnection();
      throw err;
    });
  }

  return clientPromise;
}

/**
 * Lists (and caches) the MCP server's tools.
 */
export async function listDocsTools() {
  if (cachedTools) return cachedTools;
  const client = await getMcpClient();
  const res = await client.listTools(undefined, { timeout: LIST_TIMEOUT_MS });
  cachedTools = res.tools || [];
  return cachedTools;
}

/**
 * Gemini function declarations for every Docs MCP tool.
 */
export async function getDocsFunctionDeclarations() {
  return mcpToolsToFunctionDeclarations(await listDocsTools());
}

/**
 * Parses an MCP CallToolResult produced by googleDocsTools.runDocsTool().
 * Throws DocsToolError for `isError` results.
 */
export function parseToolResult(name, result) {
  const text = (result?.content || [])
    .filter((c) => c?.type === 'text')
    .map((c) => c.text)
    .join('');

  let payload = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }

  if (result?.isError) {
    const e = payload?.error;
    if (e && typeof e === 'object') {
      throw new DocsToolError(`Google Docs ${name} failed: ${e.message || 'unknown error'}`, {
        statusCode: Number(e.status) || 500,
        reason: e.reason || null,
        toolName: name,
      });
    }
    // e.g. MCP SDK input-validation errors, which are plain text
    throw new DocsToolError(`Google Docs ${name} failed: ${text || 'unknown error'}`, {
      statusCode: /validation|invalid/i.test(text) ? 400 : 500,
      reason: 'TOOL_ERROR',
      toolName: name,
    });
  }

  if (payload === null) {
    throw new DocsToolError(`Google Docs ${name} returned an unreadable response.`, { statusCode: 502, toolName: name });
  }
  return payload;
}

/**
 * Calls a Docs MCP tool and returns its parsed JSON result.
 * @param {string} name
 * @param {object} args
 * @param {{ timeoutMs?: number }} [opts]
 */
export async function callDocsTool(name, args, { timeoutMs = READ_TOOL_TIMEOUT_MS } = {}) {
  const client = await getMcpClient();
  let result;
  try {
    result = await client.callTool({ name, arguments: args || {} }, undefined, { timeout: timeoutMs });
  } catch (err) {
    if (err instanceof DocsToolError) throw err;
    const msg = String(err?.message || err);
    const timedOut = /timed? ?out/i.test(msg) || err?.code === -32001;
    throw new DocsToolError(`Google Docs ${name} failed: ${msg}`, {
      statusCode: timedOut ? 504 : 502,
      reason: timedOut ? 'TIMEOUT' : 'MCP_TRANSPORT_ERROR',
      toolName: name,
    });
  }
  return parseToolResult(name, result);
}

/**
 * Closes the MCP transport (and the spawned server process). Safe to call repeatedly.
 */
export async function closeMcpClient() {
  const pending = clientPromise;
  const client = activeClient;
  resetConnection();
  try {
    const c = client || (pending ? await pending.catch(() => null) : null);
    if (c) await c.close();
  } catch {
    // already closed
  }
}

/**
 * Test hook: route the client through a custom transport (e.g. InMemoryTransport).
 * Pass null to restore the real stdio transport.
 */
export async function __setMcpTransportFactoryForTests(factory) {
  await closeMcpClient();
  transportFactoryOverride = factory;
}
