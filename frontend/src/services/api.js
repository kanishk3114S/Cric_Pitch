// src/services/api.js
// All API calls to our backend live here.
// Normalizes and preserves backend error messages and diagnostic classifications.

import axios from 'axios';

// Resolves backend API URL:
// Single unified deployment on Render/local: Always uses relative '/api/v1' so requests
// hit the exact same host/origin serving the bundle.
const env = (typeof import.meta !== 'undefined' && import.meta.env) ? import.meta.env : (typeof process !== 'undefined' && process.env ? process.env : {});
const rawApiBase = (env.VITE_API_BASE_URL || '').trim();
const isExternalHttps = Boolean(env.PROD && rawApiBase.startsWith('https://'));
const BASE_URL = isExternalHttps
  ? `${rawApiBase.replace(/\/$/, '')}/api/v1`
  : '/api/v1';

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 120000, // 2-minute generous timeout for deep LLM synthesis
});

// Agentic runs (tool loop + Google Docs MCP + synthesis) can take longer than a
// single deterministic synthesis, so generation endpoints get a wider window.
export const GENERATION_TIMEOUT_MS = 240000;
export const CONFIRM_TIMEOUT_MS = 60000;

function classifyFallbackErrorType(statusCode, message = '') {
  const lower = message.toLowerCase();
  if (
    statusCode === 429 && (
      lower.includes('quota') ||
      lower.includes('resource_exhausted') ||
      lower.includes('credit') ||
      lower.includes('exhausted') ||
      lower.includes('billing')
    ) ||
    lower.includes('quota exceeded') ||
    lower.includes('free-tier')
  ) {
    return 'QUOTA_EXHAUSTED';
  }
  if (statusCode === 429 || lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'RATE_LIMITED';
  }
  if (statusCode === 401 || statusCode === 403 || lower.includes('api key') || lower.includes('unauthorized')) {
    return 'AUTH_FAILURE';
  }
  if (statusCode === 408 || statusCode === 504 || lower.includes('timed out') || lower.includes('timeout')) {
    return 'TIMEOUT';
  }
  if (statusCode === 400 || lower.includes('required') || lower.includes('invalid')) {
    return 'VALIDATION_ERROR';
  }
  return 'SERVER_ERROR';
}

function getFallbackActionHint(errorType, _statusCode) {
  switch (errorType) {
    case 'QUOTA_EXHAUSTED':
      return 'Google AI Studio quota or free-tier credits exhausted. Upgrade quota or change GEMINI_API_KEY in backend/.env.';
    case 'RATE_LIMITED':
      return 'AI model request rate limit reached. Please wait 20-30 seconds, then retry.';
    case 'AUTH_FAILURE':
      return 'AI provider authentication failed. Check GEMINI_API_KEY or TAVILY_API_KEY in backend/.env.';
    case 'TIMEOUT':
      return 'Connection or generation timed out. Verify your internet connection and try again.';
    case 'VALIDATION_ERROR':
      return 'Check the required topic input and ensure parameters are valid before submitting.';
    case 'GOOGLE_AUTH_EXPIRED':
      return 'The Google OAuth refresh token expired or was revoked. Generate a new GOOGLE_REFRESH_TOKEN in backend/.env.';
    case 'GOOGLE_DOC_NOT_FOUND':
      return 'The Google Doc could not be found. Check the title in your prompt.';
    case 'CONFIRMATION_EXPIRED':
      return 'This Google Docs approval expired or was already used. Re-run your prompt for a fresh preview.';
    default:
      return 'An unexpected issue occurred on the server. You can retry the operation.';
  }
}

export function normalizeApiError(error) {
  if (error.response?.data) {
    const data = error.response.data;
    const statusCode = error.response.status || data.statusCode || 500;
    const rawMessage = data.error || data.message || error.message || 'Server error';
    const errorType = data.errorType || classifyFallbackErrorType(statusCode, rawMessage);
    const retryable = data.retryable !== undefined ? data.retryable : (errorType !== 'QUOTA_EXHAUSTED' && errorType !== 'AUTH_FAILURE' && errorType !== 'VALIDATION_ERROR');
    const actionHint = data.actionHint || getFallbackActionHint(errorType, statusCode);

    const norm = new Error(rawMessage);
    norm.name = 'ApiError';
    norm.statusCode = statusCode;
    norm.errorType = errorType;
    norm.retryable = retryable;
    norm.actionHint = actionHint;
    norm.originalError = error;
    return norm;
  }

  // Network / Connection Refused
  if (error.code === 'ERR_NETWORK' || error.message?.includes('Network Error')) {
    const norm = new Error('Cannot connect to CricPitch backend server. Ensure the server is running.');
    norm.name = 'NetworkError';
    norm.statusCode = 503;
    norm.errorType = 'SERVER_ERROR';
    norm.retryable = true;
    norm.actionHint = 'Make sure the Express backend server is running ("npm run dev" in the backend directory).';
    norm.originalError = error;
    return norm;
  }

  // Client Timeout
  if (error.code === 'ECONNABORTED' || error.message?.includes('timeout')) {
    const timeoutMs = Number(error.config?.timeout) || 120000;
    const norm = new Error(`The request timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
    norm.name = 'TimeoutError';
    norm.statusCode = 504;
    norm.errorType = 'TIMEOUT';
    norm.retryable = true;
    norm.actionHint = 'The AI model took too long to complete. Please try retrying or simplifying the prompt.';
    norm.originalError = error;
    return norm;
  }

  const norm = new Error(error.message || 'An unexpected client error occurred.');
  norm.name = 'ApiError';
  norm.statusCode = 500;
  norm.errorType = 'SERVER_ERROR';
  norm.retryable = true;
  norm.actionHint = 'Please try again.';
  norm.originalError = error;
  return norm;
}

// ── Research API calls ─────────────────────────────────────────────────────

/**
 * Calls the Cricket Research Agent and returns a compiled dossier.
 */
export const generateResearch = async (payload) => {
  try {
    return await api.post('/research/generate', payload, { timeout: GENERATION_TIMEOUT_MS });
  } catch (err) {
    throw normalizeApiError(err);
  }
};

/**
 * Downloads the dossier as a PDF.
 */
export const exportToPDF = async (dossier) => {
  try {
    return await api.post('/research/export-pdf', { dossier }, { responseType: 'blob' });
  } catch (err) {
    throw normalizeApiError(err);
  }
};

// ── Script Studio API calls ────────────────────────────────────────────────

/**
 * Calls the Script Studio to generate a 3-part Hinglish voiceover script.
 */
export const generateScript = async (payload) => {
  try {
    return await api.post('/scripts/generate', payload, { timeout: GENERATION_TIMEOUT_MS });
  } catch (err) {
    throw normalizeApiError(err);
  }
};

// ── Agentic / Google Docs API calls ────────────────────────────────────────

/**
 * Approves (approved=true) or skips (approved=false) a pending Google Docs change.
 * Resolves to the backend `data` object:
 *   { executed, toolName, operationType, documentId?, title?, docUrl?, message, nextConfirmation }
 */
export const confirmDocsAction = async (confirmationToken, approved) => {
  if (typeof confirmationToken !== 'string' || !confirmationToken) {
    throw normalizeApiError({ message: 'Missing confirmation token for the Google Docs action.' });
  }
  try {
    const response = await api.post(
      '/agent/confirm-action',
      { confirmationToken, approved: approved === true },
      { timeout: CONFIRM_TIMEOUT_MS }
    );
    if (!response.data?.success || !response.data?.data) {
      throw new Error(response.data?.message || 'Unexpected response from the Google Docs confirmation endpoint.');
    }
    return response.data.data;
  } catch (err) {
    if (err?.name === 'ApiError' || err?.name === 'NetworkError' || err?.name === 'TimeoutError') throw err;
    throw normalizeApiError(err);
  }
};

const isPendingConfirmation = (pc) =>
  Boolean(pc && typeof pc === 'object' && typeof pc.confirmationToken === 'string' && pc.operationType);

/**
 * Splits a /research/generate `data` payload into dossier + agent metadata.
 * Backward compatible with the deterministic `{ dossier }` and legacy bare-dossier shapes.
 */
export function splitResearchPayload(data) {
  if (!data || typeof data !== 'object') return { dossier: null, agent: null, pendingConfirmation: null };
  const hasEnvelope = 'dossier' in data || 'agent' in data || 'pendingConfirmation' in data;
  return {
    dossier: hasEnvelope ? data.dossier || null : data,
    agent: data.agent || null,
    pendingConfirmation: isPendingConfirmation(data.pendingConfirmation) ? data.pendingConfirmation : null,
  };
}

/**
 * Splits a /scripts/generate `data` payload into script + agent metadata.
 * Deterministic responses are the bare script object (unchanged contract).
 */
export function splitScriptPayload(data) {
  if (!data || typeof data !== 'object') return { script: null, agent: null, pendingConfirmation: null };
  const { agent = null, pendingConfirmation = null, scriptGenerated, ...rest } = data;
  const hasScript = scriptGenerated === false ? false : Boolean(rest.sections);
  return {
    script: hasScript ? rest : null,
    agent,
    pendingConfirmation: isPendingConfirmation(pendingConfirmation) ? pendingConfirmation : null,
  };
}

export default api;
