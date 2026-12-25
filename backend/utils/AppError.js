// utils/AppError.js
// A custom error class so we can throw errors with a specific HTTP status code.
// Usage: throw new AppError('Topic is required', 400)
//        throw new AppError('Sign in first', 401, { code: 'AUTH_REQUIRED' })

export class AppError extends Error {
  /**
   * @param {string} message - safe to show to the user
   * @param {number} statusCode
   * @param {{ code?: string, actionHint?: string }} [details] - `code` drives errorClassifier.js
   */
  constructor(message, statusCode, { code, actionHint } = {}) {
    super(message);
    this.statusCode = statusCode;
    if (code) this.code = code;
    if (actionHint) this.actionHint = actionHint;
  }
}
