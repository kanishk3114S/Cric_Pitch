import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, Loader2 } from 'lucide-react';
import AgentPipelineTelemetry from './AgentPipelineTelemetry';
import MatteImage from './ui/MatteImage';
import { ACCENTS } from '../utils/accents';

/**
 * Progress view while an engine is running. The request is a single HTTP call, so stages
 * are a time-based guide and labelled as one.
 *
 * @param {{ title: string, detail: string, from: number }[]} stages  `from` = seconds
 */
export default function GenerationStudioPanel({ accent, heading, topic, stages, tips, elapsedSeconds, docsRequested, toolsLabel, image }) {
  const tone = ACCENTS[accent];
  const current = stages.findLastIndex((s) => elapsedSeconds >= s.from);
  const [tip, setTip] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setTip((i) => (i + 1) % tips.length), 6000);
    return () => clearInterval(timer);
  }, [tips.length]);

  return (
    <section aria-label={heading} className="relative overflow-hidden rounded-3xl border border-theme-medium bg-theme-card shadow-theme-card">
      <div className="relative p-6 sm:p-8">
        <MatteImage src={image.src} webp={image.webp} position={image.position} fade={['left', 'bottom']} />
        <div className="relative">
          <div className="flex items-start justify-between gap-4">
            <h2 className="font-cricket-title text-4xl sm:text-5xl leading-none">{heading}</h2>
            <span className={`shrink-0 rounded-lg bg-theme-card border ${tone.border} px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${tone.ink}`}>{elapsedSeconds}s</span>
          </div>
          <p className="mt-3 max-w-md text-base font-semibold text-theme-primary break-words">{topic}</p>
        </div>
      </div>

      <div className="px-6 sm:px-8 pb-6 sm:pb-8 space-y-6">
        <ol className="space-y-1">
          {stages.map((stage, i) => {
            const done = i < current;
            const active = i === current;
            return (
              <li key={stage.title} aria-current={active ? 'step' : undefined} className={`flex items-start gap-3.5 rounded-xl p-3 transition-colors duration-300 ${active ? tone.soft : ''}`}>
                <span className={`mt-0.5 w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-xs font-bold ${done ? `${tone.dot} text-black` : active ? tone.ink : 'border border-theme-medium text-theme-muted'}`}>
                  {done ? <Check className="w-3.5 h-3.5" /> : active ? <Loader2 className="w-5 h-5 animate-spin" /> : i + 1}
                </span>
                <span>
                  <span className={`block text-base font-semibold ${done || active ? 'text-theme-primary' : 'text-theme-muted'}`}>{stage.title}</span>
                  {active && <span className="block mt-0.5 text-sm leading-relaxed text-theme-secondary">{stage.detail}</span>}
                </span>
              </li>
            );
          })}
        </ol>
        <p role="status" className="sr-only">{stages[current]?.title}</p>

        <AgentPipelineTelemetry accent={accent} elapsedSeconds={elapsedSeconds} docsRequested={docsRequested} toolsLabel={toolsLabel} />

        <div className="min-h-12 border-t border-theme-subtle pt-4 text-sm leading-relaxed text-theme-secondary">
          <AnimatePresence mode="wait">
            <motion.p key={tip} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
              {tips[tip]}
            </motion.p>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
