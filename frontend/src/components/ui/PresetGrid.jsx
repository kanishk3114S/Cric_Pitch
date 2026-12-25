import { motion } from 'framer-motion';
import { ArrowRight, Check } from 'lucide-react';
import { ACCENTS } from '../../utils/accents';
import { moveRovingFocus } from '../../utils/rovingFocus';

/**
 * Photo cards that fill the brief in one press. Arrow keys move between them.
 *
 * @param {object[]} presets  see data/presets.js
 * @param {string} activeTopic  topic currently in the brief
 */
export default function PresetGrid({ presets, activeTopic, onSelect, accent = 'emerald', label }) {
  const tone = ACCENTS[accent];
  return (
    <div role="group" aria-label={label} onKeyDown={moveRovingFocus} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {presets.map((preset, i) => {
        const active = activeTopic === preset.topic;
        return (
          <motion.button
            key={preset.topic}
            type="button"
            data-roving
            aria-pressed={active}
            onClick={() => onSelect(preset)}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: i * 0.07 }}
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.98 }}
            className={`group relative h-48 sm:h-56 overflow-hidden rounded-2xl border text-left cursor-pointer shadow-theme-card transition-colors ${
              active ? `${tone.border} ring-2 ring-current ${tone.ink}` : 'border-theme-medium hover:border-theme-strong'
            }`}
          >
            <img
              src={preset.image}
              alt=""
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 ease-standard group-hover:scale-105"
              style={{ objectPosition: preset.position }}
            />
            <span className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/55 to-black/5" aria-hidden="true" />
            <span className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between gap-3 text-white">
              <span className="min-w-0">
                <span className="block font-cricket-title text-2xl leading-none">{preset.label}</span>
                <span className="mt-1.5 block text-sm leading-snug text-white/85">{preset.hook}</span>
              </span>
              <span className="shrink-0 w-9 h-9 rounded-full bg-white/15 border border-white/30 flex items-center justify-center transition-colors group-hover:bg-white group-hover:text-black">
                {active ? <Check className="w-4 h-4" /> : <ArrowRight className="w-4 h-4" />}
              </span>
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}
