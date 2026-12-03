// agents/geminiAgentClient.js
// Gemini function-calling transport for the agentic loop, preserving CricPitch's
// resilient candidate-model fallback chain:
//   - 404 / 429 / 503 / 504 / timeout  → fail over to the next candidate model
//   - 401 / 403 / invalid key          → stop immediately (retrying is pointless)
//   - per-model timeout (40s)
// Once a model succeeds it is reused for later steps of the same run, so one
// conversation is not bounced between models unnecessarily.

import { GoogleGenAI } from '@google/genai';
import { getSanitizedKey } from '../utils/env.js';

export const AGENT_CANDIDATE_MODELS = Object.freeze([
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.0-flash',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-3.8-flash',
  'gemini-flash-latest',
]);

const PER_MODEL_TIMEOUT_MS = 40000;

function extractStatus(err) {
  let statusCode = Number(err?.status || err?.statusCode || err?.response?.status || 0);
  const msg = String(err?.message || '');
  if (!statusCode) {
    const match = msg.match(/"code"\s*:\s*(\d+)/);
    if (match) statusCode = Number(match[1]);
  }
  return { statusCode, msg };
}

export function isAuthFailure(err) {
  const { statusCode, msg } = extractStatus(err);
  const lower = msg.toLowerCase();
  return (
    statusCode === 401 ||
    statusCode === 403 ||
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid') ||
    lower.includes('unauthorized') ||
    lower.includes('permission_denied')
  );
}

/**
 * Creates a stateful Gemini caller bound to one agent run.
 *
 * @param {object} [opts]
 * @param {object} [opts.ai] - injected GoogleGenAI-like client ({ models.generateContent })
 * @param {string[]} [opts.models]
 * @param {number} [opts.timeoutMs]
 * @param {string} [opts.label] - log prefix
 * @returns {{ generate: (req: {contents: any[], config: object}) => Promise<{response: any, model: string}> }}
 */
export function createAgentModelCaller({ ai, models = AGENT_CANDIDATE_MODELS, timeoutMs = PER_MODEL_TIMEOUT_MS, label = 'Agent' } = {}) {
  let client = ai || null;
  let preferredIndex = 0;

  const getClient = () => {
    if (client) return client;
    const apiKey = getSanitizedKey('GEMINI_API_KEY') || getSanitizedKey('GEMINI_API_KEY_RESEARCH');
    if (!apiKey) {
      const authErr = new Error('Gemini API key missing. Please set GEMINI_API_KEY in backend/.env');
      authErr.statusCode = 401;
      authErr.status = 401;
      throw authErr;
    }
    client = new GoogleGenAI({ apiKey });
    return client;
  };

  async function generate({ contents, config }) {
    const genai = getClient();
    let lastError = null;

    for (let i = preferredIndex; i < models.length; i++) {
      const model = models[i];
      let timer;
      try {
        const timeoutPromise = new Promise((_, reject) => {
          timer = setTimeout(() => {
            const tErr = new Error(`Model ${model} timed out after ${Math.round(timeoutMs / 1000)} seconds`);
            tErr.statusCode = 504;
            reject(tErr);
          }, timeoutMs);
        });
        const response = await Promise.race([
          genai.models.generateContent({ model, contents, config }),
          timeoutPromise,
        ]);
        preferredIndex = i;
        return { response, model };
      } catch (err) {
        lastError = err;
        if (isAuthFailure(err)) {
          const { statusCode, msg } = extractStatus(err);
          const authError = new Error(msg || 'API key not valid. Please pass a valid API key.');
          authError.statusCode = statusCode || 401;
          authError.status = statusCode || 401;
          throw authError;
        }
        if (process.env.NODE_ENV !== 'test') {
          const { statusCode, msg } = extractStatus(err);
          console.warn(`⚠️ [${label}] Model ${model} failed (HTTP ${statusCode || 'n/a'}): ${msg.slice(0, 140)}. Trying next candidate...`);
        }
      } finally {
        clearTimeout(timer);
      }
    }

    const finalError = new Error(`All Gemini candidate models failed: ${lastError?.message || 'unknown error'}`);
    if (lastError?.status) finalError.status = lastError.status;
    if (lastError?.statusCode) finalError.statusCode = lastError.statusCode;
    if (lastError?.code) finalError.code = lastError.code;
    throw finalError;
  }

  return { generate };
}
