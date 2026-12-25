// src/utils/authErrors.js
// Plain-language copy for the ?authError= flag the OAuth callback redirects back with.

const MESSAGES = {
  access_denied: 'Google sign-in was cancelled. Nothing was shared with CricPitch.',
  session_expired: 'That sign-in link timed out. Please start again.',
  state_mismatch: 'We could not verify that sign-in attempt. Please start again from this page.',
  email_unverified: 'Your Google email address is not verified yet. Verify it with Google, then sign in again.',
  not_configured: 'Google sign-in has not been set up on this server yet.',
  sign_in_failed: 'Google sign-in did not finish. Please try again.',
};

/** Unknown flags fall back to a generic message: the raw value is never displayed. */
export function readAuthError(search) {
  const flag = new URLSearchParams(search || '').get('authError');
  if (!flag) return null;
  return Object.hasOwn(MESSAGES, flag) ? MESSAGES[flag] : MESSAGES.sign_in_failed;
}
