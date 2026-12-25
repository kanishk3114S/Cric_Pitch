import { useRef, useState } from 'react';
import { motion, useMotionValueEvent, useReducedMotion, useScroll } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import Button from '../ui/Button';
import { DELIVERIES, OVER_START } from '../../data/overDemo';

const N = DELIVERIES.length;
const CHART_H = 100;
const toY = (needed) => 6 + (1 - needed / OVER_START.needed) * (CHART_H - 12);

const CHART_PATH = DELIVERIES.reduce(
  (d, b, i) => `${d} H ${i + 0.5} V ${toY(b.needed)}`,
  `M 0 ${toY(OVER_START.needed)}`
);

function markStyle(mark, state) {
  if (state === 'ahead') return 'border-theme-medium text-theme-muted bg-transparent';
  if (mark === 'W') return 'border-transparent bg-[#B81520] text-white';
  if (mark.startsWith('6')) return 'border-transparent bg-emerald-700 text-white';
  return 'border-theme-strong bg-theme-elevated text-theme-primary';
}

/** Scroll through a real chase. The equation, the graph and the script move together. */
export default function OverSection({ onWriteScript }) {
  const ref = useRef(null);
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  useMotionValueEvent(scrollYProgress, 'change', (p) => setActive(Math.min(N - 1, Math.max(0, Math.floor(p * N)))));

  const goTo = (i) => {
    const box = ref.current.getBoundingClientRect();
    const travel = box.height - window.innerHeight;
    window.scrollTo({ top: window.scrollY + box.top + travel * ((i + 0.5) / N), behavior: reduceMotion ? 'auto' : 'smooth' });
  };
  const onKeyDown = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = Math.min(N - 1, Math.max(0, active + step));
    goTo(next);
    e.currentTarget.querySelectorAll('button')[next]?.focus({ preventScroll: true });
  };

  const ball = DELIVERIES[active];
  const previous = DELIVERIES[active - 1];
  const won = ball.needed === 0;
  const enter = reduceMotion ? false : { opacity: 0, y: 22 };

  return (
    <section ref={ref} id="over" aria-labelledby="over-title" className="relative scroll-mt-0" style={{ height: `${N * 42 + 100}svh` }}>
      <div className="sticky top-16 h-[calc(100svh-4rem)] overflow-hidden">
        <div aria-hidden="true" className="absolute inset-0 transition-opacity duration-700" style={{ opacity: 0.25 + (active / N) * 0.75, background: 'radial-gradient(60rem 36rem at 15% 40%, var(--accent-subtle), transparent 70%)' }} />
        <div className="relative h-full max-w-7xl mx-auto px-4 sm:px-6 py-5 sm:py-10 flex flex-col">
          <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-1">
            <h2 id="over-title" className="font-cricket-title text-[clamp(2rem,5vw*var(--ui-scale),4rem)] leading-none">Watch an over become a script</h2>
            <p className="text-sm sm:text-base text-theme-secondary">India v Pakistan, MCG, 23 October 2022</p>
          </div>

          <div className="flex-1 min-h-0 grid gap-4 lg:gap-12 lg:grid-cols-[5fr_7fr] content-center items-center">
            <div className="flex lg:block items-end gap-4">
              <motion.p
                key={ball.needed}
                initial={reduceMotion ? false : { opacity: 0, scale: 1.25 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', stiffness: 260, damping: 20 }}
                className={`origin-bottom-left font-cricket-title leading-[0.8] text-[clamp(5.5rem,min(24vw*var(--ui-scale),34svh*var(--ui-scale)),18rem)] tabular-nums ${won ? 'text-ink-emerald' : 'text-theme-primary'}`}
              >
                {won ? 'Won' : ball.needed}
              </motion.p>
              <p className="lg:mt-5 text-lg sm:text-2xl font-semibold text-theme-secondary">
                {won ? 'off the last ball' : `needed from ${ball.left} ${ball.left === 1 ? 'ball' : 'balls'}`}
              </p>
            </div>

            <div className="rounded-3xl border border-theme-medium bg-theme-card shadow-theme-card p-5 sm:p-8 lg:min-h-80 flex flex-col">
              <p className="text-sm font-semibold text-theme-muted">
                <span className="mr-2.5 text-ink-amber tabular-nums">{ball.over}</span>{ball.event}
              </p>
              <p className="hidden sm:block mt-5 text-lg leading-snug text-theme-dim min-h-[2lh]">{previous?.line}</p>
              <motion.p
                key={active}
                initial={enter}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
                className="mt-3 text-[clamp(1.25rem,2.6vw*var(--ui-scale),2.1rem)] leading-[1.25] font-bold text-theme-primary min-h-[4lh] sm:min-h-[3lh]"
              >
                {ball.line}{' '}
                <span className="whitespace-nowrap font-semibold text-ink-amber">[{ball.pause}]</span>
              </motion.p>
              <div className="mt-auto pt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-theme-muted">Sample narration</p>
                <Button variant={won ? 'primary' : 'secondary'} size="md" iconRight={ArrowRight} onClick={onWriteScript}>Write this script</Button>
              </div>
            </div>
          </div>

          <div>
            <svg viewBox={`0 0 ${N} ${CHART_H}`} preserveAspectRatio="none" className="block w-full h-10 sm:h-20" aria-hidden="true">
              <path d={CHART_PATH} fill="none" stroke="var(--border-strong)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeDasharray="3 5" />
              <path
                d={CHART_PATH}
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth="4"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
                style={{ clipPath: `inset(-10% ${100 - ((active + 0.55) / N) * 100}% -10% 0)`, transition: 'clip-path 0.45s cubic-bezier(0.4,0,0.2,1)' }}
              />
            </svg>
            <div role="group" aria-label="Deliveries" onKeyDown={onKeyDown} className="mt-2 grid grid-cols-11 select-none">
              {DELIVERIES.map((b, i) => (
                <button
                  key={i}
                  type="button"
                  tabIndex={i === active ? 0 : -1}
                  aria-current={i === active ? 'step' : undefined}
                  aria-label={`${b.over}, ${b.event}. ${b.needed} needed from ${b.left}`}
                  onClick={() => goTo(i)}
                  className="group/ball h-12 sm:h-14 grid place-items-center cursor-pointer rounded-lg"
                >
                  <span className={`grid place-items-center w-7 h-7 sm:w-11 sm:h-11 rounded-full border-2 text-[11px] sm:text-sm font-bold transition-[transform,background-color,color] duration-300 group-hover/ball:scale-110 ${markStyle(b.mark, i > active ? 'ahead' : 'done')} ${i === active ? 'scale-125 ring-2 ring-offset-2 ring-ink-amber ring-offset-theme-app' : ''}`}>
                    {b.mark}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
