import { CheckCircle2, CircleSlash, ExternalLink, Info, Loader2, XCircle, Cpu } from 'lucide-react';
import { DocsEmblem } from './ui/GoogleDocsPoweredBadge';
import useDocsActionStore from '../store/useDocsActionStore';

const STATUS_STYLES = {
  ok: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 [.dark_&]:text-emerald-300',
  error: 'border-red-500/30 bg-red-500/10 text-red-700 [.dark_&]:text-red-300',
  queued: 'border-[#4285F4]/30 bg-[#4285F4]/10 text-[#1a56c4] [.dark_&]:text-[#8ab4f8]',
  skipped: 'border-theme-subtle bg-theme-elevated text-theme-muted',
};

// Trace statuses from the backend agent loop: ok | queued | skipped | error.
function statusKey(status) {
  return Object.hasOwn(STATUS_STYLES, status) ? status : 'skipped';
}

/**
 * Shows what the agent did (summary, tool trace, notices) and the outcome of any
 * Google Docs changes reviewed in this workspace.
 *
 * @param {object|null} agentRun  backend `agent` block
 * @param {'research'|'script'} source
 */
export default function AgentRunSummaryCard({ agentRun, source, className = '' }) {
  const docsSource = useDocsActionStore((s) => s.source);
  const completed = useDocsActionStore((s) => s.completed);
  const pending = useDocsActionStore((s) => s.pendingConfirmation);

  const ownDocs = docsSource === source;
  const results = ownDocs ? completed : [];
  const awaiting = ownDocs && Boolean(pending);

  if (!agentRun && !results.length && !awaiting) return null;

  const trace = agentRun?.trace || [];
  const notices = agentRun?.notices || [];
  const agentic = agentRun?.mode === 'agentic';

  return (
    <div className={`rounded-2xl border border-theme-subtle bg-theme-card shadow-theme-card p-5 space-y-4 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-[#4285F4]/10 border border-[#4285F4]/30 flex items-center justify-center">
            {agentic ? <Cpu className="w-4 h-4 text-[#4285F4]" /> : <DocsEmblem className="w-4 h-4" />}
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-theme-primary">
              {agentic ? 'Agent run' : 'Google Docs request'}
            </h3>
            {agentic && (
              <p className="text-[11px] font-mono text-theme-muted">
                {agentRun.steps} step{agentRun.steps === 1 ? '' : 's'}
                {agentRun.durationMs ? ` · ${(agentRun.durationMs / 1000).toFixed(1)}s` : ''}
                {agentRun.model ? ` · ${agentRun.model}` : ''}
              </p>
            )}
          </div>
        </div>
        {awaiting && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border border-[#4285F4]/30 bg-[#4285F4]/10 text-[#1a56c4] [.dark_&]:text-[#8ab4f8]">
            <Loader2 className="w-3 h-3 animate-spin" /> Waiting for your approval
          </span>
        )}
      </div>

      {agentRun?.summary && (
        <p className="text-sm text-theme-secondary leading-relaxed whitespace-pre-line">{agentRun.summary}</p>
      )}

      {trace.length > 0 && (
        <div className="space-y-1.5">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-theme-muted">Tool calls</span>
          <ol className="flex flex-wrap gap-1.5">
            {trace.map((t, i) => (
              <li
                key={`${t.step}-${t.tool}-${i}`}
                title={t.error ? `${t.label || t.tool}: ${t.error}` : t.label || t.tool}
                className={`inline-flex items-center gap-1 max-w-full px-2 py-0.5 rounded-full border text-[10.5px] font-mono ${STATUS_STYLES[statusKey(t.status)]}`}
              >
                {String(t.kind).startsWith('mcp') ? (
                  <DocsEmblem className="w-3 h-3 shrink-0" />
                ) : null}
                <span className="truncate">{t.label || t.tool}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {notices.length > 0 && (
        <ul className="space-y-1.5">
          {notices.map((n, i) => (
            <li key={i} className="flex items-start gap-2 text-xs text-theme-secondary p-2.5 rounded-xl bg-theme-elevated border border-theme-subtle">
              <Info className="w-3.5 h-3.5 shrink-0 mt-px text-amber-500" />
              <span>{n}</span>
            </li>
          ))}
        </ul>
      )}

      {results.length > 0 && (
        <div className="space-y-1.5">
          <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-theme-muted">Google Docs changes</span>
          <ul className="space-y-1.5">
            {results.map((r, i) => (
              <li
                key={i}
                className={`flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border text-xs ${
                  r.executed ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-theme-subtle bg-theme-elevated'
                }`}
              >
                <span className="flex items-start gap-2 min-w-0 text-theme-secondary">
                  {r.executed ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
                  ) : (
                    <CircleSlash className="w-4 h-4 shrink-0 text-theme-muted" />
                  )}
                  <span className="break-words">{r.message}</span>
                </span>
                {r.executed && r.docUrl && (
                  <a
                    href={r.docUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1a56c4] [.dark_&]:text-[#8ab4f8] hover:underline shrink-0"
                  >
                    Open in Google Docs <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {r.warning && (
                  <span className="w-full flex items-start gap-1.5 text-[11px] text-amber-700 [.dark_&]:text-amber-300">
                    <XCircle className="w-3 h-3 shrink-0 mt-px" /> {r.warning}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
