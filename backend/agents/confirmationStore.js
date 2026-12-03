// agents/confirmationStore.js
// Short-lived, in-memory store for Google Docs mutations awaiting human approval.
//
// Each entry holds an ordered queue of pending MCP tool calls plus serialized agent
// state. Tokens are 192-bit random, single-use, and expire after a TTL. Entries are
// removed atomically when taken, so a double-clicked "Approve" can never execute a
// change twice.
//
// NOTE: in-memory by design (CricPitch is a stateless single-instance service). If the
// backend is ever scaled horizontally, swap this module for a shared store (e.g. Redis).

import crypto from 'crypto';

export const CONFIRMATION_TTL_MS = 15 * 60 * 1000;
const MAX_ENTRIES = 200;
const SWEEP_INTERVAL_MS = 60 * 1000;

const entries = new Map();
let sweeper = null;

function ensureSweeper() {
  if (sweeper) return;
  sweeper = setInterval(sweepExpired, SWEEP_INTERVAL_MS);
  sweeper.unref?.();
}

/** Removes expired entries. Returns the number removed. */
export function sweepExpired(now = Date.now()) {
  let removed = 0;
  for (const [token, entry] of entries) {
    if (entry.expiresAt <= now) {
      entries.delete(token);
      removed++;
    }
  }
  return removed;
}

function newToken() {
  return crypto.randomBytes(24).toString('base64url');
}

/**
 * Stores a queue of pending actions and returns its token.
 * @param {object} params
 * @param {Array<object>} params.actions - pending actions (toolName, args, preview, ...)
 * @param {object} params.state - serialized agent state (agent, topic, summary, trace)
 * @param {number} [params.ttlMs]
 * @returns {{ token: string, expiresAt: number }}
 */
export function savePendingActions({ actions, state, ttlMs = CONFIRMATION_TTL_MS }) {
  if (!Array.isArray(actions) || actions.length === 0) {
    throw new Error('savePendingActions requires at least one action.');
  }
  ensureSweeper();
  sweepExpired();

  // Bound memory: evict the oldest entries first.
  while (entries.size >= MAX_ENTRIES) {
    const oldestKey = entries.keys().next().value;
    entries.delete(oldestKey);
  }

  const token = newToken();
  const now = Date.now();
  const expiresAt = now + ttlMs;
  entries.set(token, {
    actions: actions.map((a) => structuredClone(a)),
    state: structuredClone(state || {}),
    createdAt: now,
    expiresAt,
  });
  return { token, expiresAt };
}

/**
 * Atomically removes and returns an entry. Returns null if missing or expired.
 */
export function takePendingActions(token) {
  const entry = entries.get(token);
  if (!entry) return null;
  entries.delete(token);
  if (entry.expiresAt <= Date.now()) return null;
  return entry;
}

/**
 * Puts an entry back under the same token (used when execution failed so the
 * user can retry or skip). Keeps the original expiry.
 */
export function restorePendingActions(token, entry) {
  if (!entry || entry.expiresAt <= Date.now()) return false;
  entries.set(token, entry);
  return true;
}

/** Non-destructive lookup (for diagnostics/tests). */
export function peekPendingActions(token) {
  const entry = entries.get(token);
  if (!entry || entry.expiresAt <= Date.now()) return null;
  return entry;
}

/** Test helper. */
export function __clearConfirmationStore() {
  entries.clear();
}

export function confirmationStoreSize() {
  return entries.size;
}
