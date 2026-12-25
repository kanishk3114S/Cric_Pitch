import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import MatteImage from './ui/MatteImage';
import { ACCENTS } from '../utils/accents';

/** Large entry card. The heading button stretches over the card, so the whole card is one target. */
export default function EngineCard({ engine, onSelect }) {
  const tone = ACCENTS[engine.accent];
  return (
    <motion.article
      whileHover={{ y: -2 }}
      transition={{ type: 'spring', stiffness: 400, damping: 17 }}
      className="group relative h-full overflow-hidden rounded-3xl border border-theme-medium hover:border-theme-strong bg-theme-card shadow-theme-card transition-colors"
    >
      <MatteImage
        src={engine.image}
        position={engine.position}
        fade={['left', 'bottom']}
        className="left-1/3"
        imgClassName="transition-transform duration-700 ease-standard group-hover:scale-105"
      />
      <div className="relative flex flex-col min-h-[26rem] p-6 sm:p-9">
        <h3 className={`font-cricket-title text-5xl sm:text-6xl leading-none ${tone.ink}`}>
          <button type="button" onClick={onSelect} className="text-left cursor-pointer after:absolute after:inset-0 after:rounded-3xl focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:outline-ink-docs focus-visible:after:-outline-offset-4">
            {engine.title}
          </button>
        </h3>
        <p className="mt-4 max-w-xs text-base leading-relaxed text-theme-primary">{engine.summary}</p>
        <ul className="mt-6 space-y-2 text-sm font-medium text-theme-secondary">
          {engine.outputs.map((o) => (
            <li key={o} className="flex items-center gap-2.5">
              <span className={`w-1.5 h-1.5 rounded-full ${tone.dot}`} aria-hidden="true" /> {o}
            </li>
          ))}
        </ul>
        <p className={`mt-auto pt-8 inline-flex items-center gap-2 font-bold ${tone.ink}`} aria-hidden="true">
          {engine.cta} <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
        </p>
      </div>
    </motion.article>
  );
}
