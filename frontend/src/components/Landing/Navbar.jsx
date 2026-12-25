import { useEffect, useState } from 'react';
import { motion, useScroll } from 'framer-motion';
import { ThemeToggle } from '../../context/ThemeContext';
import Button from '../ui/Button';
import ProfileMenu from '../auth/ProfileMenu';

const LINKS = [
  { href: '#over', label: 'The over' },
  { href: '#engines', label: 'Engines' },
  { href: '#archive', label: 'Archive' },
  { href: '#method', label: 'Method' },
];

/** The section crossing the middle of the screen, as a hash. */
function useCurrentSection() {
  const [current, setCurrent] = useState('');
  useEffect(() => {
    const inView = new Set();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => (e.isIntersecting ? inView.add(e.target.id) : inView.delete(e.target.id)));
      const id = [...inView].at(-1);
      setCurrent(id ? `#${id}` : '');
    }, { rootMargin: '-45% 0px -50% 0px' });
    LINKS.forEach((l) => {
      const el = document.querySelector(l.href);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return current;
}

export default function Navbar({ isAuthenticated, onLaunch }) {
  const { scrollYProgress } = useScroll();
  const current = useCurrentSection();
  return (
    <header className="sticky top-0 z-40 bg-theme-header backdrop-blur-xl border-b border-theme-subtle">
      <div className="max-w-7xl mx-auto h-16 px-4 sm:px-6 flex items-center gap-3">
        <a href="/" className="flex items-center gap-2.5 min-w-0 flex-1 md:flex-none">
          <img src="/favicon.svg" alt="" className="w-8 h-8 shrink-0" />
          <span className="font-cricket-title text-2xl leading-none truncate">CricScript AI</span>
        </a>
        <nav aria-label="Page sections" className="hidden md:flex flex-1 items-center justify-center gap-1">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} aria-current={current === l.href ? 'location' : undefined} className={`h-11 px-4 inline-flex items-center rounded-lg text-sm font-semibold hover:text-theme-primary hover:bg-theme-hover transition-colors ${current === l.href ? 'text-ink-red' : 'text-theme-secondary'}`}>
              {l.label}
            </a>
          ))}
        </nav>
        <ThemeToggle />
        {/* Signed in on a phone, the hero button covers this and the profile needs the room. */}
        <div className={isAuthenticated ? 'hidden sm:block' : ''}>
          <Button size="sm" onClick={onLaunch}>{isAuthenticated ? 'Launch Studio' : 'Sign in'}</Button>
        </div>
        {isAuthenticated && <ProfileMenu redirectTo="/hub" />}
      </div>
      <motion.div aria-hidden="true" style={{ scaleX: scrollYProgress }} className="absolute inset-x-0 -bottom-px h-0.5 origin-left bg-brand" />
    </header>
  );
}
