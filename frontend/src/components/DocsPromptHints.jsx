import { Check, Plus } from 'lucide-react';
import { DocsEmblem } from './ui/GoogleDocsPoweredBadge';
import useAuthStore from '../store/useAuthStore';

/**
 * Toggleable prompt-hint pills. Each pill adds (or removes) a plain-language Google Docs
 * instruction to the existing prompt input; there is no separate Docs submit action.
 *
 * @param {{ label: string, text: string }[]} hints
 * @param {(text: string) => boolean} isActive  whether the hint text is already in the prompt
 * @param {(hint: { label: string, text: string }) => void} onToggle
 * @param {string} redirectTo  view to return to after granting Docs access
 */
export default function DocsPromptHints({ hints, isActive, onToggle, redirectTo, disabled = false, className = '' }) {
  const hasDocsScope = useAuthStore((s) => s.hasDocsScope);
  const signIn = useAuthStore((s) => s.signIn);
  const anyActive = hints.some((h) => isActive(h.text));

  return (
    <div role="group" aria-label="Google Docs instructions" className={className}>
      <p className="flex items-center gap-2 text-sm font-semibold text-theme-secondary">
        <DocsEmblem className="w-4 h-4" /> Add a Google Docs step
      </p>
      <div className="mt-2 flex flex-wrap gap-2">
        {hints.map((hint) => {
          const active = isActive(hint.text);
          return (
            <button
              key={hint.label}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onToggle(hint)}
              title={active ? `Remove: “${hint.text}”` : `Adds: “${hint.text}”`}
              className={`inline-flex items-center gap-1.5 min-h-11 sm:min-h-9 px-3.5 rounded-full border text-sm font-medium transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 ${
                active
                  ? 'bg-[#4285F4]/15 border-[#4285F4]/60 text-ink-docs'
                  : 'bg-theme-elevated border-theme-medium text-theme-secondary hover:border-[#4285F4]/60 hover:text-theme-primary'
              }`}
            >
              {active ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Plus className="w-3.5 h-3.5" aria-hidden="true" />}
              {hint.label}
            </button>
          );
        })}
      </div>
      {anyActive && !hasDocsScope && (
        <p className="mt-2.5 text-sm leading-relaxed text-theme-secondary">
          Google Docs is not connected yet.{' '}
          <button type="button" onClick={() => signIn({ redirectTo, connectDocs: true })} className="font-semibold text-ink-docs underline underline-offset-4 cursor-pointer">
            Grant Docs Access
          </button>{' '}
          and your brief will be waiting here.
        </p>
      )}
    </div>
  );
}
