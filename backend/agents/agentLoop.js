// agents/agentLoop.js
// Reusable, bounded Gemini function-calling loop shared by the Research and Script agents.
//
//   1. Send prompt + system instructions + tools: [{ functionDeclarations }] to Gemini.
//   2. If Gemini emits functionCalls:
//        - read-only tools (local, sub-agent, gdocs_list_docs, gdocs_read_doc) execute now;
//        - MUTATING Google Docs tools are NEVER executed here — they are queued for the
//          human confirmation gate and the model is told they await user approval.
//   3. Append functionResponses and repeat until Gemini answers without tool calls,
//      or MAX_AGENT_STEPS / the run deadline is hit (then a final tool-less turn is forced).

import { GEMINI_OUTPUT_CONFIG } from '../utils/geminiModels.js';

export const MAX_AGENT_STEPS = 8;
const DEFAULT_MAX_TOOL_CALLS = 16;
const DEFAULT_MAX_QUEUED_MUTATIONS = 3;
const DEFAULT_DEADLINE_MS = 150000;
const DEFAULT_TOOL_TIMEOUT_MS = 40000;
const MAX_PARALLEL_CALLS_PER_STEP = 6;

/**
 * @typedef {object} AgentTool
 * @property {object} declaration - Gemini FunctionDeclaration ({ name, description, parameters })
 * @property {'local'|'subagent'|'mcp-read'|'mcp-write'} kind
 * @property {boolean} [mutating] - true → queued for confirmation, never executed in the loop
 * @property {(args: object) => Promise<any>} [execute] - required for non-mutating tools
 * @property {(result: any) => any} [toModel] - condenses a result before it is sent back to Gemini
 * @property {(args: object) => string} [describe] - short human-readable trace label
 * @property {number} [timeoutMs]
 */

function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error(`${label} timed out after ${Math.round(ms / 1000)}s`);
        err.statusCode = 504;
        reject(err);
      }, ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/** Concatenates non-thought text parts of the first candidate. */
export function responseText(response) {
  const parts = response?.candidates?.[0]?.content?.parts || [];
  return parts
    .filter((p) => typeof p?.text === 'string' && !p.thought)
    .map((p) => p.text)
    .join('')
    .trim();
}

/** Function calls of the first candidate. */
export function responseFunctionCalls(response) {
  const parts = response?.candidates?.[0]?.content?.parts || [];
  return parts.filter((p) => p?.functionCall?.name).map((p) => p.functionCall);
}

/** Leniently extracts a JSON object from model text (handles code fences / commentary). */
export function extractJsonObject(text) {
  if (!text) return null;
  const clean = String(text).replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const first = clean.indexOf('{');
  const last = clean.lastIndexOf('}');
  if (first === -1 || last <= first) return null;
  try {
    const parsed = JSON.parse(clean.slice(first, last + 1));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

const stableKey = (name, args) => {
  const sortKeys = (v) => {
    if (Array.isArray(v)) return v.map(sortKeys);
    if (v && typeof v === 'object') {
      return Object.keys(v).sort().reduce((acc, k) => { acc[k] = sortKeys(v[k]); return acc; }, {});
    }
    return v;
  };
  return `${name}:${JSON.stringify(sortKeys(args || {}))}`;
};

/**
 * Runs the bounded agentic loop.
 *
 * @param {object} params
 * @param {string} params.agentName
 * @param {string} params.systemInstruction
 * @param {string} params.userPrompt
 * @param {Record<string, AgentTool>} params.tools
 * @param {{ generate: Function }} params.caller - from createAgentModelCaller()
 * @param {number} [params.maxSteps]
 * @param {number} [params.maxToolCalls]
 * @param {number} [params.maxQueuedMutations]
 * @param {number} [params.deadlineMs]
 * @param {number} [params.temperature]
 */
export async function runAgentLoop({
  agentName,
  systemInstruction,
  userPrompt,
  tools,
  caller,
  maxSteps = MAX_AGENT_STEPS,
  maxToolCalls = DEFAULT_MAX_TOOL_CALLS,
  maxQueuedMutations = DEFAULT_MAX_QUEUED_MUTATIONS,
  deadlineMs = DEFAULT_DEADLINE_MS,
  temperature = 0.3,
}) {
  const startedAt = Date.now();
  const functionDeclarations = Object.values(tools).map((t) => t.declaration);
  const contents = [{ role: 'user', parts: [{ text: userPrompt }] }];
  const trace = [];
  const toolResults = [];
  const queuedMutations = [];
  const queuedKeys = new Set();
  let toolCallsUsed = 0;
  let model = null;
  let stopReason = 'completed';
  let finalText = '';

  const baseConfig = {
    systemInstruction,
    temperature,
    ...GEMINI_OUTPUT_CONFIG,
    tools: functionDeclarations.length ? [{ functionDeclarations }] : undefined,
  };

  const log = (msg) => {
    if (process.env.NODE_ENV !== 'test') console.log(`🤖 [${agentName}] ${msg}`);
  };

  let step = 0;
  for (; step < maxSteps; step++) {
    if (Date.now() - startedAt > deadlineMs) {
      stopReason = 'deadline';
      break;
    }

    const { response, model: usedModel } = await caller.generate({ contents, config: baseConfig });
    model = usedModel;
    const calls = responseFunctionCalls(response);

    if (calls.length === 0) {
      finalText = responseText(response);
      log(`Step ${step + 1}: final answer from ${usedModel}.`);
      break;
    }

    // Preserve the model turn verbatim (keeps thought signatures intact for Gemini 3).
    const modelContent = response?.candidates?.[0]?.content || { role: 'model', parts: calls.map((c) => ({ functionCall: c })) };
    contents.push({ role: 'model', parts: modelContent.parts || [] });
    log(`Step ${step + 1}: ${calls.map((c) => c.name).join(', ')} (${usedModel})`);

    const responseParts = await Promise.all(
      calls.map(async (call, callIdx) => {
        const name = call.name;
        const args = call.args && typeof call.args === 'object' ? call.args : {};
        const tool = tools[name];
        const started = Date.now();
        const traceEntry = {
          step: step + 1,
          tool: name,
          kind: tool?.kind || 'unknown',
          label: tool?.describe ? safeDescribe(tool, args) : name,
          status: 'ok',
          durationMs: 0,
        };
        trace.push(traceEntry);

        const reply = (response) => ({
          functionResponse: { name, ...(call.id ? { id: call.id } : {}), response },
        });

        if (!tool) {
          traceEntry.status = 'error';
          return reply({ error: `Unknown tool "${name}". Use only the declared tools.` });
        }

        if (tool.mutating) {
          const key = stableKey(name, args);
          if (queuedKeys.has(key)) {
            traceEntry.status = 'queued';
            return reply({ status: 'ALREADY_QUEUED', message: 'This exact change is already queued for user approval. Do not repeat it.' });
          }
          if (queuedMutations.length >= maxQueuedMutations) {
            traceEntry.status = 'error';
            return reply({ error: `At most ${maxQueuedMutations} Google Docs changes can be proposed per request.` });
          }
          queuedKeys.add(key);
          queuedMutations.push({ name, args, step: step + 1 });
          traceEntry.status = 'queued';
          return reply({
            status: 'PENDING_USER_APPROVAL',
            message: 'Queued. This Google Docs change has NOT been applied: it will run only after the user approves it in the UI. Do not call it again; continue and give your final answer.',
          });
        }

        if (callIdx >= MAX_PARALLEL_CALLS_PER_STEP || toolCallsUsed >= maxToolCalls) {
          traceEntry.status = 'skipped';
          return reply({ error: 'Tool call budget exhausted for this request. Finish with the information you already have.' });
        }
        toolCallsUsed++;

        try {
          const result = await withTimeout(
            Promise.resolve().then(() => tool.execute(args)),
            tool.timeoutMs || DEFAULT_TOOL_TIMEOUT_MS,
            `Tool ${name}`
          );
          toolResults.push({ name, args, kind: tool.kind, result });
          traceEntry.durationMs = Date.now() - started;
          return reply({ output: tool.toModel ? tool.toModel(result) : result });
        } catch (err) {
          traceEntry.status = 'error';
          traceEntry.durationMs = Date.now() - started;
          traceEntry.error = String(err?.message || err).slice(0, 240);
          toolResults.push({ name, args, kind: tool.kind, error: err });
          return reply({ error: traceEntry.error });
        }
      })
    );

    contents.push({ role: 'user', parts: responseParts });
  }

  if (!finalText) {
    if (step >= maxSteps) stopReason = 'max_steps';
    log(`Forcing final answer (${stopReason}).`);
    contents.push({
      role: 'user',
      parts: [{ text: 'Tool budget reached. Do not call any more tools. Respond now with only the final JSON object described in your instructions.' }],
    });
    try {
      const { response, model: usedModel } = await caller.generate({
        contents,
        config: { ...baseConfig, toolConfig: { functionCallingConfig: { mode: 'NONE' } } },
      });
      model = usedModel;
      finalText = responseText(response);
    } catch (err) {
      // Callers fall back to deterministic defaults when the final JSON is missing.
      log(`Final answer could not be generated: ${err?.message || err}`);
      finalText = '';
    }
  }

  return {
    finalText,
    finalJson: extractJsonObject(finalText),
    trace,
    toolResults,
    queuedMutations,
    stopReason,
    model,
    steps: Math.min(step + 1, maxSteps),
    durationMs: Date.now() - startedAt,
  };
}

function safeDescribe(tool, args) {
  try {
    return String(tool.describe(args)).slice(0, 160);
  } catch {
    return tool.declaration?.name || 'tool';
  }
}
