import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, X } from 'lucide-react';
import useAuthStore from '../../store/useAuthStore';

/** Dismissible message for sign-in problems on screens without the sign-in gate. */
export default function AuthNotice() {
  const authError = useAuthStore((s) => s.authError);
  const setAuthError = useAuthStore((s) => s.setAuthError);
  return (
    <div role="alert" className="fixed inset-x-4 bottom-4 z-[90] flex justify-center pointer-events-none">
      <AnimatePresence>
        {authError && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-auto flex items-center gap-3 max-w-lg rounded-2xl border border-theme-strong bg-theme-card pl-4 pr-1.5 py-1.5 text-sm text-theme-primary shadow-theme-popover"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 text-ink-amber" aria-hidden="true" />
            <p className="py-2">{authError}</p>
            <button type="button" onClick={() => setAuthError(null)} aria-label="Dismiss message" className="w-11 h-11 shrink-0 flex items-center justify-center rounded-xl text-theme-muted hover:text-theme-primary hover:bg-theme-hover cursor-pointer">
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
