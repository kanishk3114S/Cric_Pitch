import { useEffect, useRef, useState } from 'react';
import { motion, useMotionTemplate, useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import Button from '../ui/Button';
import Magnetic from '../ui/Magnetic';
import MatteImage from '../ui/MatteImage';
import GoogleSignInButton from '../auth/GoogleSignInButton';
import GoogleDocsPoweredBadge from '../ui/GoogleDocsPoweredBadge';
import useCricketBall from '../../hooks/useCricketBall';

const LINES = ['Every ball.', 'Every pulse.', 'Every turning point.'];

const DELIVERIES = [
  { key: 'seam', label: 'Seam up' },
  { key: 'swing', label: 'Swing' },
  { key: 'spin', label: 'Leg break' },
];

/** Resting place of the ball: beside the headline on wide screens, above it on phones. */
function ballLayout(w, h) {
  if (w >= 1024) {
    // Follow the interface scale (index.css) so the ball stays in proportion with the headline.
    const scale = Number(getComputedStyle(document.documentElement).getPropertyValue('--ui-scale')) || 1;
    const r = Math.min(h * 0.27, w * 0.15) * scale;
    return { r, cx: w - Math.max((w - 1280 * scale) / 2, 24) - r * 1.08, cy: r + h * (scale < 1 ? 0.1 : 0.07) };
  }
  const r = Math.min(w * 0.21, h * 0.13);
  return { r, cx: w - r * 1.12, cy: r + 10 };
}

export default function HeroSection({ isAuthenticated, onLaunch }) {
  const ref = useRef(null);
  const hostRef = useRef(null);
  const grip = useRef(null);
  const reduceMotion = useReducedMotion();
  const [zone, setZone] = useState(null);
  const { ball, ready } = useCricketBall({ hostRef, getLayout: ballLayout, reducedMotion: Boolean(reduceMotion) });

  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['0%', reduceMotion ? '0%' : '14%']);
  useMotionValueEvent(scrollYProgress, 'change', (p) => ball.current?.setScroll(p));

  // Floodlight that follows the pointer across the stand
  const lx = useMotionValue(70);
  const ly = useMotionValue(30);
  const beam = useMotionTemplate`radial-gradient(34rem circle at ${useSpring(lx, { stiffness: 90, damping: 20 })}% ${useSpring(ly, { stiffness: 90, damping: 20 })}%, rgb(255 244 220 / 0.30), transparent 70%)`;

  useEffect(() => {
    const el = ref.current;
    const measure = () => setZone(ballLayout(el.clientWidth, el.clientHeight));
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onPointerMove = (e) => {
    if (e.pointerType !== 'mouse') return;
    const box = ref.current.getBoundingClientRect();
    ball.current?.light(e.clientX - box.left, e.clientY - box.top);
    if (reduceMotion) return;
    lx.set(((e.clientX - box.left) / box.width) * 100);
    ly.set(((e.clientY - box.top) / box.height) * 100);
  };

  const onGrab = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    grip.current = { x: e.clientX, y: e.clientY, t: e.timeStamp };
  };
  const onDrag = (e) => {
    const g = grip.current;
    if (!g) return;
    ball.current?.drag(e.clientX - g.x, e.clientY - g.y, (e.timeStamp - g.t) / 1000);
    grip.current = { x: e.clientX, y: e.clientY, t: e.timeStamp };
  };
  const onDrop = (e) => {
    if (!grip.current) return;
    ball.current?.release(e.timeStamp - grip.current.t);
    grip.current = null;
  };

  return (
    <section ref={ref} onPointerMove={onPointerMove} aria-labelledby="hero-title" className="relative overflow-hidden min-h-[calc(100svh-4rem)] flex items-end">
      <motion.div style={{ y }} className="absolute inset-x-0 top-0 h-[62%] lg:h-full">
        <MatteImage
          src="/images/cricket/stadium-mcg-4k.jpg"
          webp="/images/cricket/stadium-mcg-1920.webp 1920w, /images/cricket/stadium-mcg-4k.webp 3840w"
          fade={['bottom', 'left']}
          position="60% 50%"
          priority
        />
      </motion.div>
      <motion.div aria-hidden="true" style={{ background: beam }} className="absolute inset-0 pointer-events-none mix-blend-soft-light" />
      <div ref={hostRef} aria-hidden="true" className={`absolute inset-0 pointer-events-none transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`} />

      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 pt-40 lg:pt-28 pb-12 sm:pb-16 pointer-events-none [&_a]:pointer-events-auto [&_button]:pointer-events-auto">
        <h1 id="hero-title" className="font-cricket-title leading-[0.88] text-[clamp(3.4rem,min(10vw*var(--ui-scale),17svh*var(--ui-scale)),8.5rem)] text-theme-primary">
          {LINES.map((line, i) => (
            <span key={line} className={`block overflow-hidden pt-[0.06em] -mt-[0.06em] ${i === 1 ? 'text-ink-red' : ''}`}>
              <motion.span
                className="block"
                initial={{ y: reduceMotion ? 0 : '105%' }}
                animate={{ y: 0 }}
                transition={{ type: 'spring', stiffness: 110, damping: 20, delay: 0.08 + i * 0.1 }}
              >
                {line}{' '}
              </motion.span>
            </span>
          ))}
        </h1>

        <div className="mt-7 grid gap-7 lg:grid-cols-[minmax(0,36rem)_1fr] lg:items-end">
          <p className="text-lg sm:text-xl leading-relaxed text-theme-secondary">
            CricScript reads the scorecards, pitch reports and press conferences, then writes a Hinglish documentary script in your own storytelling rhythm.
          </p>
          <div className="flex flex-col sm:flex-row lg:justify-end gap-3">
            <Magnetic className="[&_a]:w-full [&_button]:w-full sm:[&_a]:w-auto sm:[&_button]:w-auto">
              {isAuthenticated ? (
                <Button size="xl" iconRight={ArrowRight} onClick={onLaunch}>Launch Studio</Button>
              ) : (
                <GoogleSignInButton redirectTo="/hub">Sign in with Google</GoogleSignInButton>
              )}
            </Magnetic>
            <a href="#over" className="inline-flex items-center justify-center h-14 px-7 rounded-2xl font-semibold border border-theme-strong bg-theme-card text-theme-primary hover:bg-theme-hover transition-colors">
              Watch an over become a script
            </a>
          </div>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <GoogleDocsPoweredBadge align="left" className="pointer-events-auto" />
          {ready && !reduceMotion && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} role="group" aria-label="Bowl the ball" className="flex items-center gap-1 rounded-2xl border border-theme-medium bg-theme-card p-1">
              <span className="pl-3 pr-1 text-sm font-semibold text-theme-muted">Bowl it</span>
              {DELIVERIES.map((d) => (
                <button key={d.key} type="button" onClick={() => ball.current?.bowl(d.key)} className="h-11 px-3 sm:px-4 rounded-xl text-sm font-semibold text-theme-primary cursor-pointer hover:bg-theme-hover active:scale-95 transition-[background-color,transform]">
                  {d.label}
                </button>
              ))}
            </motion.div>
          )}
        </div>
      </div>

      {/* Grab area over the ball. A flourish only, so it stays out of the tab order. */}
      {ready && zone && (
        <div
          aria-hidden="true"
          title="Drag to spin"
          onPointerDown={onGrab}
          onPointerMove={onDrag}
          onPointerUp={onDrop}
          onPointerCancel={onDrop}
          className="absolute rounded-full cursor-grab active:cursor-grabbing touch-pan-y select-none"
          style={{ left: zone.cx - zone.r, top: zone.cy - zone.r, width: zone.r * 2, height: zone.r * 2 }}
        />
      )}
    </section>
  );
}
