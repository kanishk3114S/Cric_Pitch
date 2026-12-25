import { motion } from 'framer-motion';
import { AlertTriangle, ArrowLeft, FileText, Loader2, ShieldCheck, UserRound } from 'lucide-react';
import Button from '../ui/Button';
import MatteImage from '../ui/MatteImage';
import GoogleSignInButton from './GoogleSignInButton';
import { ThemeToggle } from '../../context/ThemeContext';
import useAuthStore from '../../store/useAuthStore';
import { getPathFromView } from '../../utils/routing';

const DESTINATIONS = { hub: 'the studio', research: 'the Research Desk', script: 'the Script Studio' };

const POINTS = [
  { icon: UserRound, text: 'Your name, email and photo identify you. We never see your Google password.' },
  { icon: FileText, text: 'CricScript can only open the Google Docs it creates for you, nothing else in your Drive. You can untick this and add it later.' },
  { icon: ShieldCheck, text: 'Every change to a Google Doc is previewed and waits for your approval.' },
];

/** Shown in place of a studio view while the visitor is signed out. */
export default function SignInGate({ view, isChecking, onBack }) {
  const authError = useAuthStore((s) => s.authError);
  const hydrate = useAuthStore((s) => s.hydrate);

  return (
    <div className="relative min-h-screen flex flex-col bg-theme-app">
      <MatteImage
        src="/images/cricket/stadium-mcg.jpg"
        fade={['bottom']}
        position="50% 40%"
        priority
        className="h-[62vh]"
      />

      <header className="relative z-10 flex items-center justify-between px-4 sm:px-6 py-4">
        <Button variant="secondary" size="sm" icon={ArrowLeft} onClick={onBack}>Home</Button>
        <ThemeToggle />
      </header>

      <main id="main" tabIndex={-1} className="relative z-10 flex-1 flex items-center justify-center px-4 pb-16">
        {isChecking ? (
          <p role="status" className="flex items-center gap-3 rounded-2xl bg-theme-card border border-theme-medium px-5 py-4 text-theme-secondary shadow-theme-popover">
            <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Checking your session
          </p>
        ) : (
          <motion.section
            aria-labelledby="gate-title"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="w-full max-w-lg rounded-3xl bg-theme-card border border-theme-medium shadow-theme-popover p-6 sm:p-9"
          >
            <h1 id="gate-title" className="font-cricket-title text-5xl sm:text-6xl leading-[0.95] text-theme-primary">
              Creator sign-in
            </h1>
            <p className="mt-3 text-base leading-relaxed text-theme-secondary">
              Sign in to open {DESTINATIONS[view] || DESTINATIONS.hub}. No database, no stored passwords — your scripts stay yours and sync straight to your own Google Docs.
            </p>

            {authError && (
              <div role="alert" className="mt-5 flex items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-sm text-theme-primary">
                <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-ink-amber" aria-hidden="true" />
                <div>
                  <p>{authError}</p>
                  <button type="button" onClick={() => { useAuthStore.getState().setAuthError(null); hydrate(); }} className="mt-1 font-semibold underline underline-offset-4 cursor-pointer">
                    Check again
                  </button>
                </div>
              </div>
            )}

            <GoogleSignInButton redirectTo={getPathFromView(view)} className="mt-6 w-full" />

            <ul className="mt-7 space-y-3.5 border-t border-theme-subtle pt-6">
              {POINTS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-start gap-3 text-sm leading-relaxed text-theme-secondary">
                  <Icon className="w-4 h-4 mt-1 shrink-0 text-ink-red" aria-hidden="true" />
                  <span>{text}</span>
                </li>
              ))}
            </ul>
          </motion.section>
        )}
      </main>
    </div>
  );
}
