import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, ChevronDown, LogOut } from 'lucide-react';
import Button from '../ui/Button';
import { DocsEmblem } from '../ui/GoogleDocsPoweredBadge';
import GoogleSignInButton from './GoogleSignInButton';
import useAuthStore from '../../store/useAuthStore';

function Avatar({ user, className = 'w-8 h-8 text-xs' }) {
  const [failed, setFailed] = useState(false);
  const initials = String(user.name || user.email).split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return (
    <span className={`shrink-0 rounded-full overflow-hidden bg-brand text-white font-bold flex items-center justify-center ${className}`} aria-hidden="true">
      {user.picture && !failed ? (
        <img src={user.picture} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="w-full h-full object-cover" />
      ) : (
        initials
      )}
    </span>
  );
}

/** Creator Profile Pill: identity, role, Google Docs status and sign-out. */
export default function ProfileMenu({ redirectTo = '/hub', onSignedOut }) {
  const user = useAuthStore((s) => s.user);
  const hasDocsScope = useAuthStore((s) => s.hasDocsScope);
  const isSigningOut = useAuthStore((s) => s.isSigningOut);
  const logout = useAuthStore((s) => s.logout);
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!user) return null;

  const handleSignOut = async () => {
    const signedOut = await logout();
    if (signedOut) onSignedOut?.();
    else setOpen(false);
  };

  return (
    <div
      ref={rootRef}
      className="relative shrink-0"
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Account: ${user.name}. Google Docs ${hasDocsScope ? 'connected' : 'not connected'}`}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 h-11 p-1.5 lg:pr-3 rounded-full border border-theme-medium bg-theme-elevated hover:border-theme-strong text-theme-primary transition-colors cursor-pointer"
      >
        <span className="relative">
          <Avatar user={user} />
          <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-theme-elevated ${hasDocsScope ? 'bg-emerald-500' : 'bg-amber-500'}`} />
        </span>
        <span className="hidden lg:block max-w-32 truncate text-sm font-semibold">{user.name}</span>
        <ChevronDown className={`hidden lg:block w-4 h-4 text-theme-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id={panelId}
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-full mt-2 w-[min(20rem,calc(100vw-2rem))] origin-top-right rounded-2xl border border-theme-medium bg-theme-card shadow-theme-popover p-4 z-50"
          >
            <div className="flex items-center gap-3">
              <Avatar user={user} className="w-11 h-11 text-base" />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2">
                  <span className="font-bold text-theme-primary truncate">{user.name}</span>
                  <span className={`shrink-0 rounded-md px-2 py-0.5 text-xs font-semibold ${user.role === 'admin' ? 'bg-brand text-white' : 'bg-theme-sunken text-theme-secondary'}`}>
                    {user.role === 'admin' ? 'Admin' : 'Creator'}
                  </span>
                </p>
                <p className="text-sm text-theme-muted truncate" title={user.email}>{user.email}</p>
              </div>
            </div>

            <div className="mt-4 rounded-xl bg-theme-elevated border border-theme-subtle p-3.5">
              <p className="flex items-center gap-2 text-sm font-semibold text-theme-primary">
                <DocsEmblem className="w-5 h-5" />
                {hasDocsScope ? 'Google Docs connected' : 'Google Docs not connected'}
                {hasDocsScope && <CheckCircle2 className="w-4 h-4 ml-auto text-ink-emerald" aria-hidden="true" />}
              </p>
              {!hasDocsScope && (
                <>
                  <p className="mt-1.5 text-sm leading-relaxed text-theme-secondary">Save and update your own docs from any prompt.</p>
                  <GoogleSignInButton size="sm" connectDocs redirectTo={redirectTo} className="mt-3 w-full">Grant Docs Access</GoogleSignInButton>
                </>
              )}
            </div>

            <Button variant="secondary" icon={LogOut} isLoading={isSigningOut} onClick={handleSignOut} className="mt-3 w-full">
              Sign out
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
