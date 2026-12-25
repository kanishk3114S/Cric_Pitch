import { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import Button from '../ui/Button';
import Magnetic from '../ui/Magnetic';
import GoogleSignInButton from '../auth/GoogleSignInButton';

/** The ground starts dark and the floodlights come up as it scrolls into view. */
export default function FinaleSection({ isAuthenticated, onLaunch }) {
  const ref = useRef(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 0.8', 'end end'] });
  // Floodlights flicker once before they hold.
  const dark = useTransform(scrollYProgress, [0, 0.35, 0.42, 0.48, 0.55, 0.85], [0.94, 0.86, 0.5, 0.8, 0.55, 0.12]);
  const scale = useTransform(scrollYProgress, [0, 1], [reduceMotion ? 1 : 1.12, 1]);

  return (
    <section ref={ref} aria-labelledby="finale-title" className="relative overflow-hidden bg-black text-white min-h-[85svh] flex items-end">
      <motion.picture style={{ scale }} className="absolute inset-0 origin-[64%_10%]">
        <source srcSet="/images/cricket/stadium-floodlights-1920.webp 1920w, /images/cricket/stadium-floodlights-4k.webp 3840w" sizes="100vw" type="image/webp" />
        <img src="/images/cricket/stadium-floodlights-4k.jpg" alt="" loading="lazy" decoding="async" className="w-full h-full object-cover object-[64%_0%]" />
      </motion.picture>
      <motion.div aria-hidden="true" style={{ opacity: reduceMotion ? 0.12 : dark }} className="absolute inset-0 bg-black" />
      <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black via-black/75 via-45% to-transparent" />
      <div className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 pt-64 pb-16 sm:pb-20 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
        <div>
          <h2 id="finale-title" className="font-cricket-title text-[clamp(3rem,9vw*var(--ui-scale),7.5rem)] leading-[0.88]">Lights are on.<br />Your over.</h2>
          <p className="mt-4 max-w-lg text-lg text-white/90">Bring a match you can’t stop thinking about. Leave with a script you can record tonight.</p>
        </div>
        <Magnetic>
          {isAuthenticated ? (
            <Button size="xl" iconRight={ArrowRight} onClick={onLaunch}>Launch Studio</Button>
          ) : (
            <GoogleSignInButton redirectTo="/hub">Sign in with Google</GoogleSignInButton>
          )}
        </Magnetic>
      </div>
    </section>
  );
}
