import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import Button from '../ui/Button';
import MatteImage from '../ui/MatteImage';
import GoogleSignInButton from '../auth/GoogleSignInButton';
import GoogleDocsPoweredBadge from '../ui/GoogleDocsPoweredBadge';

const LINES = ['Every ball.', 'Every pulse.', 'Every turning point.'];

export default function HeroSection({ isAuthenticated, onLaunch }) {
  const ref = useRef(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const y = useTransform(scrollYProgress, [0, 1], ['0%', reduceMotion ? '0%' : '14%']);

  return (
    <section ref={ref} aria-labelledby="hero-title" className="relative overflow-hidden min-h-[calc(100svh-4rem)] flex items-end">
      <motion.div style={{ y }} className="absolute inset-0">
        <MatteImage
          src="/images/cricket/stadium-mcg-4k.jpg"
          webp="/images/cricket/stadium-mcg-4k.webp"
          fade={['bottom', 'left']}
          position="60% 50%"
          priority
        />
      </motion.div>

      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 pt-28 pb-14 sm:pb-20">
        <h1 id="hero-title" className="font-cricket-title leading-[0.88] text-[clamp(3.4rem,11.5vw,9.5rem)] text-theme-primary">
          {LINES.map((line, i) => (
            <motion.span
              key={line}
              className={`block ${i === 1 ? 'text-ink-red' : ''}`}
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: i * 0.1, ease: [0.4, 0, 0.2, 1] }}
            >
              {line}{' '}
            </motion.span>
          ))}
        </h1>

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,36rem)_1fr] lg:items-end">
          <p className="text-lg sm:text-xl leading-relaxed text-theme-secondary">
            CricScript reads the scorecards, pitch reports and press conferences, then writes a Hinglish documentary script in your own storytelling rhythm.
          </p>
          <div className="flex flex-col sm:flex-row lg:justify-end gap-3">
            {isAuthenticated ? (
              <Button size="xl" iconRight={ArrowRight} onClick={onLaunch}>Launch Studio</Button>
            ) : (
              <GoogleSignInButton redirectTo="/hub">Sign in with Google</GoogleSignInButton>
            )}
            <a href="#engines" className="inline-flex items-center justify-center h-14 px-7 rounded-2xl font-semibold border border-theme-strong bg-theme-card text-theme-primary hover:bg-theme-hover transition-colors">
              See the engines
            </a>
          </div>
        </div>
        <GoogleDocsPoweredBadge align="left" className="mt-8" />
      </div>
    </section>
  );
}
