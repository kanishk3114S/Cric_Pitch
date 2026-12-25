import { ArrowLeft } from 'lucide-react';
import { ThemeToggle } from '../../context/ThemeContext';
import GoogleDocsPoweredBadge from '../ui/GoogleDocsPoweredBadge';
import ProfileMenu from '../auth/ProfileMenu';

/** Shared header for the hub and both workspaces. Everything but the title is fixed width, so it never overflows. */
export default function StudioHeader({ title, backLabel, onBack, redirectTo, onSignedOut, children }) {
  return (
    <header className="sticky top-0 z-40 bg-theme-header backdrop-blur-xl border-b border-theme-subtle">
      <div className="max-w-7xl mx-auto h-16 px-3 sm:px-6 flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onBack}
          aria-label={backLabel}
          title={backLabel}
          className="w-11 h-11 shrink-0 flex items-center justify-center rounded-full text-theme-secondary hover:text-theme-primary hover:bg-theme-hover transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" aria-hidden="true" />
        </button>
        <p className="min-w-0 flex-1 truncate font-cricket-title text-2xl leading-none text-theme-primary">{title}</p>
        {children}
        <GoogleDocsPoweredBadge size="sm" className="hidden md:inline-flex" />
        <ThemeToggle />
        <ProfileMenu redirectTo={redirectTo} onSignedOut={onSignedOut} />
      </div>
    </header>
  );
}
