// middleware/errorClassifier.js
// Classifies backend, upstream AI (Gemini), and search provider errors into structured, actionable categories.

function cleanErrorMessage(rawMsg) {
  if (!rawMsg) return 'An unexpected error occurred.';
  let msg = String(rawMsg);

  // If message contains embedded JSON like {"error":{"code":429,"message":"..."}}, extract clean message
  if (msg.includes('{"error":') || msg.includes('{"code":')) {
    try {
      const jsonStart = msg.indexOf('{');
      const jsonStr = msg.slice(jsonStart);
      const parsed = JSON.parse(jsonStr);
      if (parsed?.error?.message) {
        return parsed.error.message.replace(/\\n/g, '\n').replace(/\\"/g, '"');
      }
      if (parsed?.message) {
        return parsed.message.replace(/\\n/g, '\n').replace(/\\"/g, '"');
      }
    } catch {
      // fallback to regex extraction
      const match = msg.match(/"message"\s*:\s*"([^"]+)"/);
      if (match && match[1]) {
        return match[1].replace(/\\n/g, '\n').replace(/\\"/g, '"');
      }
    }
  }

  // Strip noisy prefixes
  msg = msg.replace(/^(Script generation failed[^:]*:\s*|Research synthesis failed[^:]*:\s*|All Gemini candidate models failed[^:]*:\s*)/i, '');
  return msg.trim();
}

/** Sign-in, permission and CSRF errors raised by this app, keyed by `err.code`. */
const ACCESS_ERRORS = {
  AUTH_REQUIRED: { statusCode: 401, actionHint: 'Sign in with Google to continue. Your prompt is kept.' },
  AUTH_EXPIRED: { statusCode: 401, actionHint: 'Sign in with Google again to continue. Your prompt is kept.' },
  AUTH_NOT_CONFIGURED: { statusCode: 503, actionHint: 'The site owner needs to finish setting up Google sign-in (GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and a SESSION_SECRET of 32+ characters).' },
  FORBIDDEN: { statusCode: 403, actionHint: 'Sign in with an account that has access, or ask an administrator.' },
  GOOGLE_DOCS_AUTH_REQUIRED: { statusCode: 403, actionHint: 'Choose "Grant Docs Access" and tick the Google Drive box on Google’s screen. Your prompt is kept.' },
  GOOGLE_AUTH_UNAVAILABLE: { statusCode: 503, retryable: true, actionHint: 'Google did not respond in time. Nothing was changed; try again in a moment.' },
  CONFIRMATION_FORBIDDEN: { statusCode: 403, actionHint: 'Sign in with the Google account that requested this change to approve or skip it.' },
  CSRF_REJECTED: { statusCode: 403, actionHint: 'Reload CricPitch and try again from the app itself.' },
};

function classifyAccessError(err, code) {
  if (!Object.hasOwn(ACCESS_ERRORS, code)) return null;
  const known = ACCESS_ERRORS[code];
  return {
    statusCode: known.statusCode,
    errorType: code,
    retryable: known.retryable === true,
    message: String(err.message),
    actionHint: err.actionHint || known.actionHint,
  };
}

/**
 * Google Docs / Drive (MCP) and confirmation-gate errors. Returns null when the
 * error is not Docs-related so the generic AI/search rules below apply.
 */
function classifyGoogleDocsError(err, { status, code, lowerMsg, cleanedMsg }) {
  const reason = String(err?.reason || '').toLowerCase();
  const isGoogle = err?.provider === 'google' || lowerMsg.includes('google docs') || lowerMsg.includes('google drive');

  // Pending confirmation expired / already used
  if (code === 'CONFIRMATION_NOT_FOUND') {
    return {
      statusCode: 404,
      errorType: 'CONFIRMATION_EXPIRED',
      retryable: false,
      message: cleanedMsg || 'This Google Docs confirmation has expired or was already used.',
      actionHint: 'Pending Google Docs changes expire after 15 minutes and can be used once. Re-run your prompt to get a fresh preview.',
    };
  }

  // Integration not configured on the server
  if (code === 'GOOGLE_DOCS_NOT_CONFIGURED' || reason === 'google_docs_not_configured') {
    return {
      statusCode: 503,
      errorType: 'GOOGLE_DOCS_UNAVAILABLE',
      retryable: false,
      message: cleanedMsg || 'Google Docs integration is not configured on the server.',
      actionHint: 'Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to backend/.env and restart the backend.',
    };
  }

  // The user's Google access expired or was revoked ("Testing" consent-screen apps: after 7 days)
  if (
    lowerMsg.includes('invalid_grant') ||
    reason === 'invalid_grant' ||
    lowerMsg.includes('token has been expired or revoked') ||
    (isGoogle && (status === 401 || lowerMsg.includes('invalid_client') || reason === 'invalid_client'))
  ) {
    return {
      statusCode: 401,
      errorType: 'GOOGLE_AUTH_EXPIRED',
      retryable: false,
      message: cleanedMsg || 'Your Google access has expired or was revoked.',
      actionHint: 'Choose "Grant Docs Access" to reconnect your Google account, then try again.',
    };
  }

  if (!isGoogle) return null;

  // The API is switched off in the site owner's Google Cloud project. Google reports this
  // as a 403, but no permission the user grants can fix it.
  if (
    reason === 'accessnotconfigured' ||
    reason === 'service_disabled' ||
    /api has not been used in project|api .*is disabled/.test(lowerMsg)
  ) {
    const api = /drive(\.googleapis\.com| api)/.test(lowerMsg) ? 'Google Drive API' : 'Google Docs API';
    return {
      statusCode: 503,
      errorType: 'GOOGLE_DOCS_UNAVAILABLE',
      retryable: true,
      message: `The ${api} is switched off for this site, so nothing was saved.`,
      actionHint: `Your Google permission is fine. The site owner needs to enable the ${api} in Google Cloud, wait a few minutes, then choose "Try again".`,
    };
  }

  if (status === 403 || reason.includes('insufficient') || reason.includes('forbidden') || lowerMsg.includes('insufficient permission') || lowerMsg.includes('permission')) {
    return {
      statusCode: 403,
      errorType: 'GOOGLE_PERMISSION_DENIED',
      retryable: false,
      message: cleanedMsg || 'Google denied access to this document.',
      actionHint: 'Make sure the Google account you signed in with can edit this doc, or choose "Grant Docs Access" again and tick the Google Drive box.',
    };
  }

  if (status === 404 || reason === 'notfound' || reason === 'not_found' || lowerMsg.includes('not found')) {
    return {
      statusCode: 404,
      errorType: 'GOOGLE_DOC_NOT_FOUND',
      retryable: false,
      message: cleanedMsg || 'The Google Doc could not be found.',
      actionHint: 'CricScript can only open docs it created with this Google account. The doc may also have been trashed.',
    };
  }

  if (status === 429 || reason.includes('ratelimit') || reason.includes('quota') || lowerMsg.includes('quota') || lowerMsg.includes('rate limit')) {
    return {
      statusCode: 429,
      errorType: 'GOOGLE_QUOTA_EXCEEDED',
      retryable: true,
      message: cleanedMsg || 'Google Docs / Drive API quota exceeded.',
      actionHint: 'Google Docs API requests are being throttled. Wait about a minute and approve again.',
    };
  }

  if (status === 504 || reason === 'timeout' || lowerMsg.includes('timed out')) {
    return {
      statusCode: 504,
      errorType: 'TIMEOUT',
      retryable: true,
      message: cleanedMsg || 'Google Docs request timed out.',
      actionHint: 'Google Docs did not respond in time. Nothing was changed; you can approve again.',
    };
  }

  if (status === 400) {
    return {
      statusCode: 400,
      errorType: 'VALIDATION_ERROR',
      retryable: false,
      message: cleanedMsg || 'The Google Docs change could not be applied.',
      actionHint: 'The proposed change was rejected (e.g. section not found or document changed). Re-run your prompt for a fresh preview.',
    };
  }

  return null;
}

export function classifyError(err) {
  const rawMessage = String(err?.message || err?.error || '');
  const status = Number(err?.statusCode || err?.status || err?.response?.status || (err?.code === 'ECONNABORTED' ? 504 : 500));
  const code = String(err?.code || err?.error?.code || '');
  const lowerMsg = rawMessage.toLowerCase();
  const cleanedMsg = cleanErrorMessage(rawMessage);

  const accessClassified = classifyAccessError(err, code);
  if (accessClassified) return accessClassified;

  const googleClassified = classifyGoogleDocsError(err, { status, code, lowerMsg, cleanedMsg });
  if (googleClassified) return googleClassified;

  // 1. Quota / Credits Exhausted / Billing / Free Tier
  if (
    (status === 429 && (
      lowerMsg.includes('quota') ||
      lowerMsg.includes('resource_exhausted') ||
      lowerMsg.includes('credit') ||
      lowerMsg.includes('exhausted') ||
      lowerMsg.includes('allowance') ||
      lowerMsg.includes('billing') ||
      lowerMsg.includes('plan')
    )) ||
    lowerMsg.includes('quota exceeded') ||
    lowerMsg.includes('resource has been exhausted') ||
    lowerMsg.includes('free-tier usage limit') ||
    lowerMsg.includes('insufficient credits') ||
    lowerMsg.includes('generate content requests per day limit exceeded') ||
    lowerMsg.includes('generate content input tokens per day limit exceeded')
  ) {
    return {
      statusCode: 429,
      errorType: 'QUOTA_EXHAUSTED',
      retryable: false,
      message: cleanedMsg || 'AI model quota or free-tier usage limit exhausted.',
      actionHint: 'Google AI Studio free-tier or plan quota has been exhausted. Check your API usage on Google AI Studio or configure a new API key in backend/.env.',
    };
  }

  // 2. Transient Rate Limit (Too many requests in short burst)
  if (
    status === 429 ||
    lowerMsg.includes('rate limit') ||
    lowerMsg.includes('too many requests') ||
    lowerMsg.includes('rate_limit_exceeded') ||
    lowerMsg.includes('tpm') ||
    lowerMsg.includes('rpm')
  ) {
    return {
      statusCode: 429,
      errorType: 'RATE_LIMITED',
      retryable: true,
      message: cleanedMsg || 'Provider rate limit exceeded. Too many requests sent in a short window.',
      actionHint: 'The LLM provider is throttling rapid requests. Please pause for 20-30 seconds, then retry.',
    };
  }

  // 3. Authentication & API Key Failure
  if (
    status === 401 ||
    status === 403 ||
    lowerMsg.includes('api key') ||
    lowerMsg.includes('unauthorized') ||
    lowerMsg.includes('api_key_invalid') ||
    lowerMsg.includes('forbidden') ||
    lowerMsg.includes('permission denied') ||
    lowerMsg.includes('missing. please set')
  ) {
    return {
      statusCode: status === 401 ? 401 : 403,
      errorType: 'AUTH_FAILURE',
      retryable: false,
      message: cleanedMsg || 'AI provider authentication failed. Missing or invalid API key.',
      actionHint: 'Check GEMINI_API_KEY or TAVILY_API_KEY in your backend/.env file and ensure it is valid and activated.',
    };
  }

  // 4. Timeouts & Connection Drops
  if (
    status === 408 ||
    status === 504 ||
    code === 'ECONNABORTED' ||
    code === 'ETIMEDOUT' ||
    code === 'ENOTFOUND' ||
    lowerMsg.includes('timed out') ||
    lowerMsg.includes('timeout') ||
    lowerMsg.includes('deadline exceeded')
  ) {
    return {
      statusCode: 504,
      errorType: 'TIMEOUT',
      retryable: true,
      message: cleanedMsg || 'Request timed out while connecting to upstream search or AI generation services.',
      actionHint: 'Network connection or model inference timed out. Please verify your connection and retry.',
    };
  }

  // 5. Input Validation Errors
  if (
    status === 400 ||
    lowerMsg.includes('required') ||
    lowerMsg.includes('validation') ||
    lowerMsg.includes('must be a non-empty')
  ) {
    return {
      statusCode: 400,
      errorType: 'VALIDATION_ERROR',
      retryable: false,
      message: cleanedMsg || 'Invalid generation request parameters.',
      actionHint: 'Please check your topic and key points inputs and try again.',
    };
  }

  // 6. Generic / Server-side Generation Failure
  return {
    statusCode: status >= 400 && status < 600 ? status : 500,
    errorType: 'SERVER_ERROR',
    retryable: true,
    message: cleanedMsg || 'An unexpected error occurred during synthesis on the server.',
    actionHint: 'The server or AI model encountered an unexpected failure. You can retry the operation.',
  };
}
