import { useId } from 'react';

const DOCS_BADGE_TOOLTIP =
  'Prompt naturally to create, read, update, or delete Google Docs via MCP — changes always ask for your approval first.';

/** Simplified Google-Docs-style document emblem (blue sheet, folded corner, text lines). */
export function DocsEmblem({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" focusable="false">
      <path d="M6 2h8.5L20 7.5V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" fill="#4285F4" />
      <path d="M14.5 2 20 7.5h-3.5a2 2 0 0 1-2-2V2z" fill="#A1C2FA" />
      <rect x="7.5" y="11" width="9" height="1.5" rx="0.75" fill="#fff" />
      <rect x="7.5" y="14" width="9" height="1.5" rx="0.75" fill="#fff" />
      <rect x="7.5" y="17" width="6" height="1.5" rx="0.75" fill="#fff" />
    </svg>
  );
}

/**
 * "Google Docs Powered" capability badge with an accessible hover/focus tooltip.
 * Purely informational: the Docs tools are driven by the existing prompt inputs.
 *
 * @param {'sm'|'md'} size
 * @param {'left'|'right'|'center'} align  horizontal anchor of the tooltip
 */
export default function GoogleDocsPoweredBadge({ size = 'md', align = 'right', className = '' }) {
  const tooltipId = useId();
  const compact = size === 'sm';

  const alignClass =
    align === 'left' ? 'left-0' : align === 'center' ? 'left-1/2 -translate-x-1/2' : 'right-0';

  // Callers may pass responsive display classes (e.g. "hidden md:inline-flex");
  // a base `inline-flex` here would override `hidden`, so only add it otherwise.
  const display = /(^|\s)hidden(\s|$)/.test(className) ? '' : 'inline-flex';

  return (
    <span className={`relative group/docs ${display} ${className}`}>
      <span
        tabIndex={0}
        aria-describedby={tooltipId}
        className={`inline-flex items-center rounded-full border border-[#4285F4]/30 bg-[#4285F4]/10 text-ink-docs font-semibold whitespace-nowrap select-none transition-colors hover:bg-[#4285F4]/15 ${
          compact ? 'gap-1.5 pl-2 pr-1.5 py-1 text-xs' : 'gap-2 pl-2.5 pr-2 py-1.5 text-sm'
        }`}
      >
        <span className="relative inline-flex">
          <DocsEmblem className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
        </span>
        <span>Google Docs Powered</span>
        <span
          className={`font-bold rounded-full bg-[#1a56c4] text-white ${
            compact ? 'text-[10px] px-1.5 py-px' : 'text-[11px] px-1.5 py-0.5'
          }`}
        >
          MCP
        </span>
      </span>

      <span
        id={tooltipId}
        role="tooltip"
        className={`pointer-events-none absolute top-full mt-2 ${alignClass} z-50 w-64 rounded-xl border border-theme-medium bg-theme-elevated px-3.5 py-2.5 text-xs font-normal whitespace-normal leading-relaxed text-theme-secondary shadow-lg opacity-0 translate-y-1 transition-[opacity,transform] duration-150 group-hover/docs:opacity-100 group-hover/docs:translate-y-0 group-focus-within/docs:opacity-100 group-focus-within/docs:translate-y-0`}
      >
        {DOCS_BADGE_TOOLTIP}
      </span>
    </span>
  );
}
