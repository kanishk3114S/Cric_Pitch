import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  FilePen,
  FileMinus2,
  Trash2,
  X,
  Loader2,
} from 'lucide-react';
import Button from './ui/Button';
import { DocsEmblem } from './ui/GoogleDocsPoweredBadge';
import useDocsActionStore from '../store/useDocsActionStore';
import { confirmDocsAction, needsDocsAccess, needsSignIn } from '../services/api';
import useAuthStore from '../store/useAuthStore';
import GoogleSignInButton from './auth/GoogleSignInButton';

// Visual + copy configuration per operation type.
const OPERATIONS = {
  CREATE: {
    title: 'Create a new Google Doc',
    icon: FilePlus2,
    tone: 'emerald',
    approveLabel: 'Approve and apply',
  },
  APPEND: {
    title: 'Add content to a Google Doc',
    icon: FilePen,
    tone: 'blue',
    approveLabel: 'Approve and apply',
  },
  UPDATE: {
    title: 'Edit a Google Doc',
    icon: FilePen,
    tone: 'blue',
    approveLabel: 'Approve and apply',
  },
  DELETE_CONTENT: {
    title: 'Remove content from a Google Doc',
    icon: FileMinus2,
    tone: 'red',
    approveLabel: 'Approve deletion',
  },
  DELETE_DOC: {
    title: 'Move a Google Doc to Trash',
    icon: Trash2,
    tone: 'red',
    approveLabel: 'Approve and move to Trash',
  },
};

const TONES = {
  emerald: {
    header: 'bg-emerald-500/10 border-emerald-500/30',
    icon: 'bg-emerald-500/15 border-emerald-500/40 text-ink-emerald',
    chip: 'bg-emerald-500/15 border-emerald-500/30 text-ink-emerald',
    button: 'emerald',
  },
  blue: {
    header: 'bg-[#4285F4]/10 border-[#4285F4]/30',
    icon: 'bg-[#4285F4]/15 border-[#4285F4]/40 text-ink-docs',
    chip: 'bg-[#4285F4]/15 border-[#4285F4]/30 text-ink-docs',
    button: 'emerald',
  },
  red: {
    header: 'bg-red-500/10 border-red-500/30',
    icon: 'bg-red-500/15 border-red-500/40 text-ink-red',
    chip: 'bg-red-500/15 border-red-500/30 text-ink-red',
    button: 'primary',
  },
};

function PreviewBlock({ label, text, variant, count }) {
  if (!text) return null;
  const styles =
    variant === 'remove'
      ? 'border-red-500/30 bg-red-500/5 text-theme-primary'
      : 'border-emerald-500/30 bg-emerald-500/5 text-theme-primary';
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs font-semibold text-theme-muted">
        <span className={variant === 'remove' ? 'text-ink-red' : 'text-ink-emerald'}>
          {variant === 'remove' ? '− ' : '+ '}
          {label}
        </span>
        {typeof count === 'number' && <span>{count.toLocaleString()} chars</span>}
      </div>
      <pre
        tabIndex={0}
        className={`max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded-xl border px-3 py-2.5 text-sm leading-relaxed font-sans ${styles}`}
      >
        {text}
      </pre>
    </div>
  );
}

/**
 * Review dialog for Google Docs changes proposed by the agents.
 * Nothing is written to Google Docs until the user presses Approve.
 *
 * @param {string} redirectTo  view to return to after signing in or reconnecting Docs
 */
export default function DocsConfirmationModal({ redirectTo }) {
  const pending = useDocsActionStore((s) => s.pendingConfirmation);
  const status = useDocsActionStore((s) => s.status);
  const error = useDocsActionStore((s) => s.error);
  const completed = useDocsActionStore((s) => s.completed);
  const startSyncing = useDocsActionStore((s) => s.startSyncing);
  const recordResult = useDocsActionStore((s) => s.recordResult);
  const setSyncError = useDocsActionStore((s) => s.setSyncError);
  const dropPending = useDocsActionStore((s) => s.dropPending);
  const markDocsDisconnected = useAuthStore((s) => s.markDocsDisconnected);

  // Result of the final approved change, shown until the user closes the dialog.
  const [syncedResult, setSyncedResult] = useState(null);
  const [expiredError, setExpiredError] = useState(null);
  const dialogRef = useRef(null);
  const inFlight = useRef(false);

  const isSyncing = status === 'syncing';
  const open = Boolean(pending) || Boolean(syncedResult) || Boolean(expiredError);

  const decide = useCallback(
    async (approved) => {
      if (!pending || inFlight.current) return;
      inFlight.current = true;
      startSyncing();
      try {
        const result = await confirmDocsAction(pending.confirmationToken, approved);
        recordResult(result);
        if (approved && result.executed && !result.nextConfirmation) setSyncedResult(result);
      } catch (err) {
        const normalized = {
          message: err?.message || 'The Google Docs change could not be applied.',
          errorType: err?.errorType || 'SERVER_ERROR',
          actionHint: err?.actionHint || null,
        };
        if (needsDocsAccess(normalized)) markDocsDisconnected();
        if (!approved && needsSignIn(normalized)) {
          // Skipping while signed out: nothing was changed, so just let go of it.
          dropPending();
        } else if (['CONFIRMATION_EXPIRED', 'CONFIRMATION_FORBIDDEN'].includes(normalized.errorType)) {
          // Token is gone, or belongs to another account: it cannot be retried here.
          dropPending(normalized);
          setExpiredError(normalized);
        } else {
          // Server restored the pending change: user may retry or skip.
          setSyncError(normalized);
        }
      } finally {
        inFlight.current = false;
      }
    },
    [pending, startSyncing, recordResult, setSyncError, dropPending, markDocsDisconnected]
  );

  const close = useCallback(() => {
    setSyncedResult(null);
    setExpiredError(null);
  }, []);

  // Escape = Skip (never while a request is in flight); lock page scroll while open.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape' || isSyncing) return;
      e.preventDefault();
      if (pending) decide(false);
      else close();
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, isSyncing, pending, decide, close]);

  // Move focus into the dialog whenever its content changes (new change, synced, expired).
  useEffect(() => {
    if (open) dialogRef.current?.focus();
  }, [open, pending?.confirmationToken, syncedResult]);

  // Keep Tab focus inside the dialog.
  const trapFocus = (e) => {
    if (e.key !== 'Tab' || !dialogRef.current) return;
    const focusable = dialogRef.current.querySelectorAll(
      'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const op = pending ? OPERATIONS[pending.operationType] || OPERATIONS.UPDATE : null;
  const destructive = Boolean(pending && (pending.isDestructive || op?.tone === 'red'));
  const tone = TONES[destructive ? 'red' : op?.tone || 'blue'];
  const preview = pending?.preview || {};
  const position = completed.length + 1;
  const total = completed.length + (pending?.queueLength || 1);
  const OpIcon = op?.icon || FilePen;
  const reconnect = status === 'error' && (needsSignIn(error) || needsDocsAccess(error));

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="docs-confirmation-overlay"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: 'none' }}
          transition={{ duration: 0.15 }}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="docs-confirm-title"
            aria-describedby="docs-confirm-summary"
            tabIndex={-1}
            onKeyDown={trapFocus}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98, pointerEvents: 'none' }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative w-full sm:max-w-xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-theme-medium bg-theme-card shadow-2xl overflow-hidden outline-none"
          >
            {/* ── Synced state ── */}
            {syncedResult && !pending && (
              <div className="p-6 sm:p-7 space-y-5">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-ink-emerald shrink-0">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <h2 id="docs-confirm-title" className="text-lg font-bold text-theme-primary">
                      Synced to Google Docs
                    </h2>
                    <p id="docs-confirm-summary" className="text-sm text-theme-secondary mt-0.5 break-words">
                      {syncedResult.message}
                    </p>
                    {syncedResult.warning && (
                      <p className="mt-2 text-xs text-ink-amber flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                        <span>{syncedResult.warning}</span>
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                  <Button variant="secondary" onClick={close}>
                    Done
                  </Button>
                  {syncedResult.docUrl && (
                    <a
                      href={syncedResult.docUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl text-sm font-semibold text-white bg-[#1a56c4] hover:bg-[#1f63de] transition-colors"
                    >
                      <DocsEmblem className="w-4 h-4" />
                      Open in Google Docs
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            )}

            {/* ── Expired state ── */}
            {expiredError && !pending && !syncedResult && (
              <div className="p-6 sm:p-7 space-y-5">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-ink-amber shrink-0">
                    <AlertTriangle className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <h2 id="docs-confirm-title" className="text-lg font-bold text-theme-primary">
                      {expiredError.errorType === 'CONFIRMATION_FORBIDDEN' ? 'This change belongs to another account' : 'This approval has expired'}
                    </h2>
                    <p id="docs-confirm-summary" className="text-sm text-theme-secondary mt-0.5">
                      {expiredError.message} Nothing was changed in Google Docs.
                    </p>
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button variant="secondary" onClick={close}>
                    Close
                  </Button>
                </div>
              </div>
            )}

            {/* ── Review state ── */}
            {pending && (
              <>
                <div className={`flex items-start justify-between gap-3 px-5 sm:px-6 py-4 border-b ${tone.header}`}>
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${tone.icon}`}>
                      <OpIcon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${tone.chip}`}>
                          {destructive ? 'Needs careful review' : 'Approval needed'}
                        </span>
                        {total > 1 && (
                          <span className="text-xs text-theme-muted">
                            Change {position} of {total}
                          </span>
                        )}
                      </div>
                      <h2 id="docs-confirm-title" className="text-base sm:text-lg font-bold text-theme-primary mt-1">
                        {op.title}
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => decide(false)}
                    disabled={isSyncing}
                    className="w-11 h-11 -mt-1 -mr-2 shrink-0 flex items-center justify-center rounded-xl text-theme-muted hover:text-theme-primary hover:bg-theme-hover transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    aria-label="Skip this change and keep it local only"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-4 space-y-4">
                  <div className="flex items-center gap-2.5 p-3 rounded-xl bg-theme-elevated border border-theme-subtle">
                    <DocsEmblem className="w-6 h-6 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-theme-primary truncate" title={pending.targetDocTitle || ''}>
                        {pending.targetDocTitle || 'Untitled document'}
                      </p>
                      {preview.location && (
                        <p className="text-xs text-theme-muted truncate" title={preview.location}>
                          {preview.location}
                        </p>
                      )}
                    </div>
                  </div>

                  <p id="docs-confirm-summary" className="text-sm text-theme-secondary leading-relaxed">
                    {preview.summary}
                    {typeof preview.occurrences === 'number' && preview.occurrences > 1 && (
                      <> ({preview.occurrences} matches will change.)</>
                    )}
                  </p>

                  {preview.warning && (
                    <div className="flex items-start gap-2 p-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-sm text-theme-primary">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                      <span>{preview.warning}</span>
                    </div>
                  )}

                  <PreviewBlock
                    label={pending.operationType === 'DELETE_DOC' ? 'Document content' : 'Will be removed'}
                    text={preview.contentToRemove}
                    variant="remove"
                    count={preview.charCountRemove}
                  />
                  <PreviewBlock
                    label="Will be written"
                    text={preview.contentToWrite}
                    variant="add"
                    count={preview.charCountWrite}
                  />
                  {preview.truncated && (
                    <p className="text-xs text-theme-muted">Preview shortened. Approving applies the full change, not only the part shown here.</p>
                  )}

                  {error && status === 'error' && (
                    <div role="alert" className="flex items-start gap-2 p-3 rounded-xl border border-red-500/40 bg-red-500/10 text-sm text-theme-primary">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <div className="space-y-0.5">
                        <p className="font-semibold">{error.message}</p>
                        <p className="text-theme-secondary">
                          {error.actionHint || 'Nothing was changed. You can try again or skip this change.'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="px-5 sm:px-6 py-4 border-t border-theme-subtle bg-theme-elevated space-y-2.5">
                  {isSyncing && (
                    <div className="flex items-center gap-2 text-xs font-semibold text-ink-docs" aria-live="polite">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Syncing with Google Docs…</span>
                      <span className="flex-1 h-1 rounded-full bg-theme-sunken overflow-hidden">
                        <motion.span
                          className="block h-full w-1/3 rounded-full bg-[#4285F4]"
                          initial={{ x: '-100%' }}
                          animate={{ x: '300%' }}
                          transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
                        />
                      </span>
                    </div>
                  )}
                  <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                    <Button variant="secondary" onClick={() => decide(false)} disabled={isSyncing}>
                      Skip, keep it here only
                    </Button>
                    {reconnect ? (
                      <GoogleSignInButton size="sm" connectDocs={needsDocsAccess(error)} redirectTo={redirectTo}>
                        {needsDocsAccess(error) ? 'Grant Docs Access' : 'Continue with Google'}
                      </GoogleSignInButton>
                    ) : (
                      <Button
                        variant={tone.button}
                        onClick={() => decide(true)}
                        isLoading={isSyncing}
                        disabled={isSyncing}
                      >
                        {status === 'error' ? 'Try again' : op.approveLabel}
                      </Button>
                    )}
                  </div>
                  {pending.operationType === 'DELETE_DOC' && (
                    <p className="text-xs text-theme-muted sm:text-right">
                      Trashed docs can be restored from Google Drive Trash for 30 days.
                    </p>
                  )}
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
