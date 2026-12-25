import { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import Button from '../ui/Button';
import { RESEARCH_PRESETS } from '../../data/presets';

const SMITH = {
  label: 'Smith’s return, Edgbaston 2019',
  hook: 'Twin centuries, and the boos that stopped.',
  topic: 'Steve Smith twin centuries at Edgbaston Ashes 2019',
  points: [],
  image: '/images/cricket/smith-aura.jpg',
  position: '50% 55%',
};
const MOMENTS = [...RESEARCH_PRESETS, SMITH];

/** Panels that open on hover, tap or focus to show the brief they will fill in. */
export default function FeaturedMomentsSection({ onSelectMoment }) {
  const [open, setOpen] = useState(1);

  return (
    <section id="archive" aria-labelledby="archive-title" className="scroll-mt-28 max-w-7xl mx-auto px-4 sm:px-6 pb-20 sm:pb-28">
      <h2 id="archive-title" className="font-cricket-title text-[clamp(2.4rem,6vw*var(--ui-scale),4.5rem)] leading-none">Start from the archive</h2>
      <p className="mt-3 max-w-xl text-base sm:text-lg leading-relaxed text-theme-secondary">Open a moment to see its brief. One click and it is ready to research.</p>

      <ul className="mt-10 flex flex-col lg:flex-row gap-3 lg:h-[34rem]">
        {MOMENTS.map((m, i) => {
          const isOpen = i === open;
          return (
            <li
              key={m.topic}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setOpen(i)}
              className={`group relative overflow-hidden rounded-3xl min-w-0 text-white transition-[flex-grow,height] duration-500 ease-standard lg:h-auto lg:basis-0 ${isOpen ? 'h-[30rem] lg:grow-[7]' : 'h-20 lg:grow'}`}
            >
              <img src={m.image} alt="" loading="lazy" className={`absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-standard ${isOpen ? 'scale-100' : 'scale-110'}`} style={{ objectPosition: m.position }} />
              <span aria-hidden="true" className={`absolute inset-0 transition-opacity duration-500 bg-gradient-to-t from-black/95 via-black/60 to-black/10 ${isOpen ? 'opacity-100' : 'opacity-0'}`} />
              <span aria-hidden="true" className={`absolute inset-0 bg-black/60 transition-opacity duration-500 ${isOpen ? 'opacity-0' : 'opacity-100 group-hover:opacity-80'}`} />

              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(i)}
                onFocus={(e) => e.target.matches(':focus-visible') && setOpen(i)}
                className={`absolute inset-0 rounded-3xl cursor-pointer focus-visible:-outline-offset-4 ${isOpen ? 'pointer-events-none' : ''}`}
              >
                <span className={`absolute left-5 top-1/2 -translate-y-1/2 lg:top-auto lg:translate-y-0 lg:left-1/2 lg:bottom-6 lg:-translate-x-1/2 lg:[writing-mode:vertical-rl] lg:[text-orientation:sideways] lg:rotate-180 font-cricket-title text-2xl whitespace-nowrap transition-opacity duration-200 ${isOpen ? 'opacity-0' : 'opacity-100 delay-200'}`}>
                  {m.label}
                </span>
              </button>

              {isOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.35, delay: 0.2 }}
                  className="absolute inset-x-0 bottom-0 p-5 sm:p-8 lg:w-[36rem] pointer-events-none"
                >
                  <h3 className="font-cricket-title text-4xl sm:text-5xl leading-none">{m.label}</h3>
                  <p className="mt-2 text-base sm:text-lg text-white/90">{m.hook}</p>
                  {m.points.length > 0 && (
                    <ul className="mt-4 space-y-1.5 text-sm text-white/85">
                      {m.points.map((p) => (
                        <li key={p} className="flex gap-2.5"><span aria-hidden="true" className="mt-2 w-1.5 h-1.5 shrink-0 rounded-full bg-[#ff525d]" />{p}</li>
                      ))}
                    </ul>
                  )}
                  <Button size="lg" iconRight={ArrowUpRight} onClick={() => onSelectMoment(m)} className="mt-5 pointer-events-auto">Research this moment</Button>
                </motion.div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
