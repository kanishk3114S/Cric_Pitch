import { Check, Plus } from 'lucide-react';
import { DocsEmblem } from './ui/GoogleDocsPoweredBadge';

/**
 * Toggleable prompt-hint pills. Each pill adds (or removes) a plain-language Google Docs
 * instruction to the existing prompt input; there is no separate Docs submit action.
 *
 * @param {{ label: string, text: string }[]} hints
 * @param {(text: string) => boolean} isActive  whether the hint text is already in the prompt
 * @param {(hint: { label: string, text: string }) => void} onToggle
 */
export default function DocsPromptHints({ hints, isActive, onToggle, disabled = false, className = '' }) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-wider text-theme-muted">
        <DocsEmblem className="w-3 h-3" />
        <span>Google Docs prompt hints</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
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
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10.5px] font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4285F4]/50 ${
                active
                  ? 'bg-[#4285F4]/15 border-[#4285F4]/50 text-[#1a56c4] [.dark_&]:text-[#8ab4f8]'
                  : 'bg-theme-elevated border-theme-subtle text-theme-secondary hover:border-[#4285F4]/40 hover:text-theme-primary'
              }`}
            >
              {active ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
              <span>{hint.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
