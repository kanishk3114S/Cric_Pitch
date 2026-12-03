// agents/agentRun.js
// Shapes the public `agent` metadata block returned alongside dossiers/scripts.
// Contains only non-sensitive telemetry (tool names, labels, statuses, timings).

export function buildAgentRunSummary({ loop, summary, notices = [], docsAvailable, docsRequested }) {
  const trace = (loop?.trace || []).map((t) => ({
    step: t.step,
    tool: t.tool,
    kind: t.kind,
    label: t.label,
    status: t.status,
    durationMs: t.durationMs,
    ...(t.error ? { error: t.error } : {}),
  }));

  return {
    mode: 'agentic',
    model: loop?.model || null,
    steps: loop?.steps || 0,
    stopReason: loop?.stopReason || 'completed',
    durationMs: loop?.durationMs || 0,
    summary: typeof summary === 'string' && summary.trim() ? summary.trim().slice(0, 1200) : null,
    toolsUsed: [...new Set(trace.map((t) => t.tool))],
    trace,
    notices: notices.filter(Boolean),
    docs: {
      requested: Boolean(docsRequested),
      available: Boolean(docsAvailable),
    },
  };
}

/** Agent metadata for the deterministic path when Docs were requested but unavailable. */
export function buildDeterministicAgentSummary({ notices = [], docsRequested, docsAvailable }) {
  return {
    mode: 'deterministic',
    model: null,
    steps: 0,
    stopReason: 'completed',
    durationMs: 0,
    summary: null,
    toolsUsed: [],
    trace: [],
    notices: notices.filter(Boolean),
    docs: { requested: Boolean(docsRequested), available: Boolean(docsAvailable) },
  };
}

/** Safe string coercion for agent final-JSON fields. */
export function cleanAgentString(value, max = 300) {
  if (typeof value !== 'string') return null;
  const s = value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  return s ? s.slice(0, max) : null;
}
