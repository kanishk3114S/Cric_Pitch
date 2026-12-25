import { ChevronDown } from 'lucide-react';

/** Expandable section. `actions` sit beside the heading and stay reachable while closed. */
export default function Disclosure({ id, title, meta, open, onToggle, actions, headingClassName = '', className = '', children }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className={className}>
      <div className="flex items-center gap-1">
        <h2 id={`${id}-heading`} className="min-w-0 flex-1">
          <button type="button" aria-expanded={open} aria-controls={`${id}-body`} onClick={onToggle} className={`w-full min-h-11 flex items-center gap-3 text-left cursor-pointer ${headingClassName}`}>
            <ChevronDown className={`w-5 h-5 shrink-0 text-theme-muted transition-transform duration-200 ${open ? '' : '-rotate-90'}`} aria-hidden="true" />
            <span className="min-w-0">{title}</span>
            {meta && <span className="font-sans text-sm font-normal text-theme-muted">{meta}</span>}
          </button>
        </h2>
        {actions}
      </div>
      <div id={`${id}-body`} hidden={!open}>{children}</div>
    </section>
  );
}
