import { motion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { RESEARCH_PRESETS } from '../../data/presets';

const [STOKES, SACHIN, YUVRAJ] = RESEARCH_PRESETS;
const SMITH = {
  label: 'Smith’s return, Edgbaston 2019',
  hook: 'Twin centuries, and the boos that stopped.',
  topic: 'Steve Smith twin centuries at Edgbaston Ashes 2019',
  points: [],
  image: '/images/cricket/smith-aura.jpg',
  position: '50% 55%',
};

const MOMENTS = [
  { ...SACHIN, span: 'md:col-span-4' },
  { ...SMITH, span: 'md:col-span-2' },
  { ...YUVRAJ, span: 'md:col-span-2' },
  { ...STOKES, span: 'md:col-span-4' },
];

export default function FeaturedMomentsSection({ onSelectMoment }) {
  return (
    <section id="archive" aria-labelledby="archive-title" className="scroll-mt-16 max-w-7xl mx-auto px-4 sm:px-6 pb-20 sm:pb-28">
      <h2 id="archive-title" className="font-cricket-title text-[clamp(2.4rem,6vw,4.5rem)] leading-none">Start from the archive</h2>
      <p className="mt-3 max-w-xl text-base sm:text-lg leading-relaxed text-theme-secondary">Pick a moment and its research brief is filled in for you.</p>
      <div className="mt-10 grid grid-cols-1 md:grid-cols-6 gap-4">
        {MOMENTS.map((m, i) => (
          <motion.button
            key={m.topic}
            type="button"
            onClick={() => onSelectMoment(m)}
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.4, delay: i * 0.07 }}
            className={`group relative h-72 md:h-96 overflow-hidden rounded-3xl text-left cursor-pointer ${m.span}`}
          >
            <img src={m.image} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-standard group-hover:scale-105" style={{ objectPosition: m.position }} />
            <span className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" aria-hidden="true" />
            <span className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex items-end justify-between gap-4 text-white">
              <span>
                <span className="block font-cricket-title text-3xl sm:text-4xl leading-none">{m.label}</span>
                <span className="mt-2 block text-sm sm:text-base text-white/85">{m.hook}</span>
              </span>
              <ArrowUpRight className="w-6 h-6 shrink-0 transition-transform group-hover:-translate-y-1 group-hover:translate-x-1" aria-hidden="true" />
            </span>
          </motion.button>
        ))}
      </div>
    </section>
  );
}
