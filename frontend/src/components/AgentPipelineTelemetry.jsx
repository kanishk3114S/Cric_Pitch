import { motion } from 'framer-motion';
import { Cpu, Repeat, ShieldCheck } from 'lucide-react';
import { DocsEmblem } from './ui/GoogleDocsPoweredBadge';
import { ACCENTS } from '../utils/accents';

// Time-based estimate of where the agent is. The request is a single HTTP call, so the
// real trace is shown afterwards in the run summary; this panel only illustrates the flow.
function phaseFor(elapsedSeconds) {
  if (elapsedSeconds < 3) return 0; // planning
  if (elapsedSeconds < 14) return 1; // tool loop
  return 2; // synthesis
}

function Beam({ active, accent, reverse = false }) {
  return (
    <div className="relative flex-1 min-w-3 h-px self-center bg-theme-medium overflow-hidden" aria-hidden="true">
      {active && (
        <motion.span
          className={`absolute top-1/2 -translate-y-1/2 h-0.5 w-1/2 bg-gradient-to-r ${accent.beam}`}
          initial={{ x: reverse ? '200%' : '-100%' }}
          animate={{ x: reverse ? '-100%' : '200%' }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'linear' }}
        />
      )}
    </div>
  );
}

function Node({ icon, title, status, active, tone }) {
  return (
    <div
      className={`relative flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 flex-[3] min-w-0 text-center transition-colors ${
        active ? `${tone.border} ${tone.bg}` : 'border-theme-subtle bg-theme-elevated/60'
      }`}
    >
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${active ? tone.ink : 'text-theme-muted'}`}>
        {icon}
      </div>
      <span className="text-xs sm:text-sm font-bold text-theme-primary leading-tight">{title}</span>
      <span className={`text-xs leading-tight ${active ? tone.ink : 'text-theme-muted'}`}>
        {status}
      </span>
      {active && (
        <span className="absolute top-1.5 right-1.5 flex h-1.5 w-1.5">
          <span className={`absolute inline-flex h-full w-full rounded-full ${tone.dot} opacity-75 animate-ping`} />
          <span className={`relative inline-flex h-1.5 w-1.5 rounded-full ${tone.dot}`} />
        </span>
      )}
    </div>
  );
}

const DOCS_TONE = {
  ink: 'text-ink-docs',
  border: 'border-[#4285F4]/40',
  bg: 'bg-[#4285F4]/10',
  dot: 'bg-[#4285F4]',
};

/**
 * Agent & MCP pipeline telemetry: Gemini Agent ↔ Tool Loop ↔ Google Docs MCP Bridge.
 *
 * @param {'emerald'|'amber'} accent
 * @param {number} elapsedSeconds
 * @param {boolean} docsRequested  the prompt mentions Google Docs (bridge is engaged)
 * @param {string} toolsLabel      short description of the local tools in this workspace
 */
export default function AgentPipelineTelemetry({
  accent = 'emerald',
  elapsedSeconds = 0,
  docsRequested = false,
  toolsLabel = 'Search tools',
  className = '',
}) {
  const tone = ACCENTS[accent] || ACCENTS.emerald;
  const phase = phaseFor(elapsedSeconds);

  // Without a Docs instruction the backend runs its standard grounded pipeline (no agent loop).
  const agentStatus = docsRequested
    ? ['Planning tool calls', 'Reasoning over results', 'Writing final answer'][phase]
    : ['Planning queries', 'Grounding facts', 'Writing final answer'][phase];
  const loopStatus = phase === 0 ? 'Warming up' : phase === 1 ? `${toolsLabel} running` : 'Results collected';
  const docsStatus = !docsRequested
    ? 'Not used'
    : phase === 0
      ? 'Connecting'
      : phase === 1
        ? 'Reading & preparing'
        : 'Changes held for approval';

  return (
    <div
      className={`relative rounded-2xl border border-theme-medium bg-theme-card p-4 space-y-4 overflow-hidden ${className}`}
      role="group"
      aria-label="Agent and Google Docs status"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-theme-primary">
          Agent and Google Docs
        </span>
        <span className="text-xs text-theme-muted">Estimated</span>
      </div>

      <div className="flex items-stretch gap-1.5">
        <Node
          icon={<Cpu className="w-4 h-4" />}
          title="Gemini Agent"
          status={agentStatus}
          active
          tone={tone}
        />
        <Beam active accent={tone} />
        <Node
          icon={<Repeat className="w-4 h-4" />}
          title="Tool Loop"
          status={loopStatus}
          active={phase >= 1}
          tone={tone}
        />
        <Beam active={docsRequested && phase >= 1} accent={{ beam: 'from-transparent via-[#4285F4] to-transparent' }} />
        <Node
          icon={<DocsEmblem className="w-5 h-5" />}
          title="Google Docs MCP"
          status={docsStatus}
          active={docsRequested}
          tone={DOCS_TONE}
        />
      </div>

      <div className="flex items-start gap-2 text-sm text-theme-secondary leading-relaxed">
        <ShieldCheck className={`w-4 h-4 shrink-0 mt-0.5 ${docsRequested ? 'text-ink-docs' : tone.ink}`} />
        <span>
          {docsRequested
            ? 'The agent may read your Docs now. Any create, edit or delete is only previewed: nothing changes until you approve it.'
            : 'No Google Docs step in this brief. Your Docs are not being read.'}
        </span>
      </div>
    </div>
  );
}
