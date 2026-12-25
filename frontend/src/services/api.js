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
  withCredentials: true, // the session lives in an HttpOnly cookie
  headers: { 'X-Requested-With': 'XMLHttpRequest' }, // required by the backend CSRF guard
});

// Agentic runs (tool loop + Google Docs MCP + synthesis) can take longer than a
// single deterministic synthesis, so generation endpoints get a wider window.
export const GENERATION_TIMEOUT_MS = 240000;
export const CONFIRM_TIMEOUT_MS = 60000;

// Errors that signing in again fixes, and errors that granting Docs access fixes.
const SIGN_IN_ERRORS = new Set(['AUTH_REQUIRED', 'AUTH_EXPIRED']);
const DOCS_ACCESS_ERRORS = new Set(['GOOGLE_DOCS_AUTH_REQUIRED', 'GOOGLE_AUTH_EXPIRED']);
const NOT_RETRYABLE = new Set([
  'QUOTA_EXHAUSTED', 'AUTH_FAILURE', 'VALIDATION_ERROR', 'FORBIDDEN', 'CONFIRMATION_FORBIDDEN', 'CSRF_REJECTED',
  ...SIGN_IN_ERRORS, ...DOCS_ACCESS_ERRORS,
]);

export const needsSignIn = (error) => SIGN_IN_ERRORS.has(error?.errorType);
export const needsDocsAccess = (error) => DOCS_ACCESS_ERRORS.has(error?.errorType);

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
      return 'Choose "Grant Docs Access" to reconnect your Google account, then try again.';
    case 'AUTH_REQUIRED':
    case 'AUTH_EXPIRED':
      return 'Sign in with Google to continue. Your prompt is kept.';
    case 'GOOGLE_DOCS_AUTH_REQUIRED':
      return 'Grant access to Google Docs and Drive to continue. Your prompt is kept.';
    case 'CONFIRMATION_FORBIDDEN':
      return 'Sign in with the Google account that requested this change.';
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
    const retryable = data.retryable !== undefined ? data.retryable : !NOT_RETRYABLE.has(errorType);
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

// ── Authentication ─────────────────────────────────────────────────────────

/** Current user, or null when signed out. Never contains tokens. */
export const fetchCurrentUser = async () => {
  try {
    const { data } = await api.get('/auth/me', { timeout: 20000 });
    return data?.authenticated && data.user ? data.user : null;
  } catch (err) {
    throw normalizeApiError(err);
  }
};

export const logoutUser = async () => {
  try {
    await api.post('/auth/logout', {}, { timeout: 20000 });
  } catch (err) {
    throw normalizeApiError(err);
  }
};

/**
 * URL that starts Google sign-in (a full-page navigation, not an XHR).
 * @param {{ redirectTo?: string, connectDocs?: boolean }} [options]
 */
export function getGoogleSignInUrl({ redirectTo = '/hub', connectDocs = false } = {}) {
  const params = new URLSearchParams({ redirectTo });
  if (connectDocs) params.set('mode', 'connect-docs');
  return `${BASE_URL}/auth/google?${params}`;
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
    // With responseType 'blob' the JSON error body arrives as a Blob too.
    if (err.response?.data instanceof Blob) {
      try {
        err.response.data = JSON.parse(await err.response.data.text());
      } catch {
        err.response.data = { message: 'The PDF could not be created.' };
      }
    }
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
