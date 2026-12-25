import { motion } from 'framer-motion';
import { moveRovingFocus } from '../../utils/rovingFocus';

/**
 * Accessible tab strip (arrow keys, Home, End) with a sliding indicator.
 * Pair it with one panel: id={`${idBase}-panel`} role="tabpanel"
 * aria-labelledby={`${idBase}-tab-${active}`}.
 */
export default function Tabs({ tabs, active, onChange, idBase, label, className = '' }) {
  const onKeyDown = (e) => {
    const next = moveRovingFocus(e);
    if (next) onChange(next.dataset.key);
  };

  return (
    <div role="tablist" aria-label={label} onKeyDown={onKeyDown} className={`flex gap-1 overflow-x-auto no-scrollbar ${className}`}>
      {tabs.map((tab) => {
        const selected = tab.key === active;
        return (
          <button
            key={tab.key}
            id={`${idBase}-tab-${tab.key}`}
            type="button"
            role="tab"
            data-roving
            data-key={tab.key}
            aria-selected={selected}
            aria-controls={`${idBase}-panel`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.key)}
            className={`relative h-11 px-4 rounded-xl text-sm font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              selected ? 'text-theme-primary' : 'text-theme-muted hover:text-theme-primary'
            }`}
          >
            {selected && (
              <motion.span
                layoutId={`${idBase}-indicator`}
                className="absolute inset-0 rounded-xl bg-theme-card border border-theme-medium shadow-sm"
                transition={{ type: 'spring', stiffness: 400, damping: 32 }}
              />
            )}
            <span className="relative">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
