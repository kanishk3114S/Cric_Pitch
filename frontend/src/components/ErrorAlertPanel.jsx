import { motion } from 'framer-motion';
import { AlertTriangle, Clock, Coins, KeyRound, LogIn, RotateCcw, ServerCrash, ShieldAlert, WifiOff, X } from 'lucide-react';
import Button from './ui/Button';
import { DocsEmblem } from './ui/GoogleDocsPoweredBadge';
import GoogleSignInButton from './auth/GoogleSignInButton';
import { needsDocsAccess, needsSignIn } from '../services/api';

const CONFIG = {
  AUTH_REQUIRED: { title: 'Sign in to continue', icon: LogIn, tone: 'amber' },
  AUTH_EXPIRED: { title: 'Your session has expired', icon: LogIn, tone: 'amber' },
  AUTH_NOT_CONFIGURED: { title: 'Sign-in is not set up', icon: KeyRound },
  FORBIDDEN: { title: 'You do not have access', icon: ShieldAlert },
  CSRF_REJECTED: { title: 'Request blocked', icon: ShieldAlert },
  GOOGLE_DOCS_AUTH_REQUIRED: { title: 'Google Docs is not connected', icon: DocsEmblem, tone: 'docs' },
  GOOGLE_AUTH_EXPIRED: { title: 'Google Docs needs reconnecting', icon: DocsEmblem, tone: 'docs' },
  GOOGLE_AUTH_UNAVAILABLE: { title: 'Google did not respond', icon: WifiOff, tone: 'amber' },
  QUOTA_EXHAUSTED: { title: 'AI quota used up', icon: Coins },
  RATE_LIMITED: { title: 'Too many requests', icon: Clock, tone: 'amber' },
  AUTH_FAILURE: { title: 'AI provider rejected the server’s key', icon: KeyRound },
  TIMEOUT: { title: 'That took too long', icon: WifiOff, tone: 'amber' },
  VALIDATION_ERROR: { title: 'Check your brief', icon: AlertTriangle, tone: 'amber' },
  GOOGLE_PERMISSION_DENIED: { title: 'Google Docs refused access', icon: ShieldAlert },
  GOOGLE_DOC_NOT_FOUND: { title: 'Google Doc not found', icon: AlertTriangle, tone: 'amber' },
  GOOGLE_QUOTA_EXCEEDED: { title: 'Google Docs limit reached', icon: Clock, tone: 'amber' },
  GOOGLE_DOCS_UNAVAILABLE: { title: 'Google Docs is unavailable', icon: ServerCrash, tone: 'amber' },
  CONFIRMATION_EXPIRED: { title: 'Approval expired', icon: Clock, tone: 'amber' },
  CONFIRMATION_FORBIDDEN: { title: 'This change belongs to another account', icon: ShieldAlert },
};
const FALLBACK = { title: 'Something went wrong', icon: ServerCrash };

const TONES = {
  red: { box: 'border-red-500/40 bg-red-500/10', ink: 'text-ink-red' },
  amber: { box: 'border-amber-500/40 bg-amber-500/10', ink: 'text-ink-amber' },
  docs: { box: 'border-[#4285F4]/40 bg-[#4285F4]/10', ink: 'text-ink-docs' },
};

/** @param {string} [redirectTo] view to return to after signing in or granting access */
export default function ErrorAlertPanel({ error, onRetry, onDismiss, redirectTo, className = '' }) {
  if (!error) return null;
  const { title, icon: Icon, tone = 'red' } = CONFIG[error.errorType] || FALLBACK;
  const { box, ink } = TONES[tone];
  const signIn = needsSignIn(error);
  const grantDocs = needsDocsAccess(error);
  const canRetry = !signIn && !grantDocs && error.retryable !== false && onRetry;

  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className={`rounded-2xl border p-4 sm:p-5 ${box} ${className}`}
    >
      <div className="flex items-start gap-3.5">
        <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${ink}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-theme-primary">{title}</h2>
          <p className="mt-1 text-sm leading-relaxed text-theme-primary whitespace-pre-line break-words">{error.message}</p>
          {error.actionHint && <p className="mt-1.5 text-sm leading-relaxed text-theme-secondary">{error.actionHint}</p>}
          {(signIn || grantDocs || canRetry) && (
            <div className="mt-4">
              {signIn && <GoogleSignInButton size="sm" redirectTo={redirectTo} />}
              {grantDocs && <GoogleSignInButton size="sm" connectDocs redirectTo={redirectTo}>Grant Docs Access</GoogleSignInButton>}
              {canRetry && <Button variant="secondary" size="sm" icon={RotateCcw} onClick={onRetry}>Try again</Button>}
            </div>
          )}
        </div>
        {onDismiss && (
          <button type="button" onClick={onDismiss} aria-label="Dismiss" className="-mt-2 -mr-2 w-11 h-11 shrink-0 flex items-center justify-center rounded-xl text-theme-muted hover:text-theme-primary hover:bg-theme-hover transition-colors cursor-pointer">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </motion.div>
  );
}
