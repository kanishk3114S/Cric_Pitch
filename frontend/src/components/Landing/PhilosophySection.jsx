import { useRef, useState } from 'react';
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';
import MatteImage from '../ui/MatteImage';

const STEPS = [
  { title: 'Research with receipts', text: 'Facts come from live searches, and the dossier lists the articles they came from so you can check them before you record.' },
  { title: 'Write for the ear', text: 'Short lines, Hinglish phrasing and marked pauses. The script is built to be spoken, not read.' },
  { title: 'Approve every save', text: 'Ask for your script in Google Docs and you see exactly what will be written first. Nothing changes until you say yes.' },
];

export default function PhilosophySection() {
  const ref = useRef(null);
  const list = useRef(null);
  const reduceMotion = useReducedMotion();
  const [reached, setReached] = useState(-1);

  const { scrollYProgress: pass } = useScroll({ target: ref, offset: ['start end', 'end start'] });
  const y = useTransform(pass, [0, 1], reduceMotion ? ['0%', '0%'] : ['-8%', '8%']);

  const { scrollYProgress } = useScroll({ target: list, offset: ['start 0.75', 'end 0.55'] });
  const scaleY = useSpring(scrollYProgress, { stiffness: 140, damping: 28 });
  useMotionValueEvent(scrollYProgress, 'change', (p) => setReached(Math.floor(p * STEPS.length - 0.05)));

  return (
    <section ref={ref} id="method" aria-labelledby="method-title" className="scroll-mt-16 relative overflow-hidden border-t border-theme-subtle bg-theme-card">
      <motion.div style={{ y }} className="absolute inset-x-0 -inset-y-[10%]">
        <MatteImage src="/images/cricket/stadium-modi.jpg" position="50% 60%" fade={['left']} className="left-[45%] hidden lg:block" />
      </motion.div>
      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-32">
        <h2 id="method-title" className="font-cricket-title text-[clamp(2.4rem,6vw*var(--ui-scale),4.5rem)] leading-none max-w-2xl">From archive to microphone</h2>
        <ol ref={list} className="relative mt-14 max-w-xl space-y-14">
          <span aria-hidden="true" className="absolute left-[1.4rem] top-3 bottom-3 w-0.5 bg-theme-medium" />
          <motion.span aria-hidden="true" style={{ scaleY }} className="absolute left-[1.4rem] top-3 bottom-3 w-0.5 origin-top bg-brand" />
          {STEPS.map((s, i) => {
            const on = reduceMotion || i <= reached;
            return (
              <li key={s.title} className="relative grid grid-cols-[3rem_1fr] gap-5">
                <span aria-hidden="true" className={`grid place-items-center w-12 h-12 rounded-full border-2 font-cricket-title text-2xl pl-px transition-[background-color,color,border-color,transform] duration-300 ${on ? 'bg-brand border-brand text-white scale-110' : 'bg-theme-card border-theme-strong text-theme-muted'}`}>{i + 1}</span>
                <div className={`transition-transform duration-500 ease-standard ${on ? 'translate-x-0' : 'translate-x-3'}`}>
                  <h3 className="text-xl sm:text-2xl font-bold text-theme-primary">{s.title}</h3>
                  <p className="mt-2 text-base sm:text-lg leading-relaxed text-theme-secondary">{s.text}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
