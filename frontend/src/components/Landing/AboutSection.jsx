import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';

const WORDS = 'A scorecard tells you who won. A script makes people feel the over it turned.'.split(' ');

function Word({ children, progress, index }) {
  const opacity = useTransform(progress, [index / WORDS.length, (index + 1.6) / WORDS.length], [0.16, 1]);
  return <motion.span style={{ opacity }}>{children} </motion.span>;
}

/** The statement lights up word by word as it is scrolled, the way a teleprompter is read. */
export default function AboutSection() {
  const ref = useRef(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.9', 'end 0.5'] });

  return (
    <section aria-labelledby="about-title" className="border-y border-theme-subtle bg-theme-card">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-24 sm:py-36 grid gap-10 lg:grid-cols-[2fr_1fr] lg:items-end">
        <h2 ref={ref} id="about-title" className="font-cricket-title text-[clamp(2.6rem,7vw*var(--ui-scale),6rem)] leading-[0.95] text-theme-primary text-balance">
          {reduceMotion
            ? WORDS.join(' ')
            : WORDS.map((w, i) => <Word key={i} index={i} progress={scrollYProgress}>{w}</Word>)}
        </h2>
        <p className="text-base sm:text-lg leading-relaxed text-theme-secondary">
          Two engines share one job. The first gathers facts and keeps the source beside each one. The second turns them into three acts, under 1,000 words, with every breath marked for the mic.
        </p>
      </div>
    </section>
  );
}
