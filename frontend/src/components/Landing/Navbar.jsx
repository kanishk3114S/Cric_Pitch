import { ThemeToggle } from '../../context/ThemeContext';
import Button from '../ui/Button';
import ProfileMenu from '../auth/ProfileMenu';

const LINKS = [
  { href: '#engines', label: 'Engines' },
  { href: '#archive', label: 'Archive' },
  { href: '#method', label: 'Method' },
];

export default function Navbar({ isAuthenticated, onLaunch }) {
  return (
    <header className="sticky top-0 z-40 bg-theme-header backdrop-blur-xl border-b border-theme-subtle">
      <div className="max-w-7xl mx-auto h-16 px-4 sm:px-6 flex items-center gap-3">
        <a href="/" className="flex items-center gap-2.5 min-w-0 flex-1 md:flex-none">
          <img src="/favicon.svg" alt="" className="w-8 h-8 shrink-0" />
          <span className="font-cricket-title text-2xl leading-none truncate">CricScript AI</span>
        </a>
        <nav aria-label="Page sections" className="hidden md:flex flex-1 items-center justify-center gap-1">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="h-11 px-4 inline-flex items-center rounded-lg text-sm font-semibold text-theme-secondary hover:text-theme-primary hover:bg-theme-hover transition-colors">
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
    </header>
  );
}
