// src/store/useDocsActionStore.js
// Shared state for the "ask before changing Google Docs" flow.
// One pending Google Docs change is reviewed at a time; `source` scopes it to the
// workspace (research | script) that produced it.
//
// status: 'idle' | 'awaiting' | 'syncing' | 'error'
//   awaiting → modal open, waiting for Approve / Skip
//   syncing  → approval request in flight
//   error    → approval failed (change restored server-side; user may retry or skip)

import { create } from 'zustand';

const initialState = {
  source: null,
  pendingConfirmation: null,
  status: 'idle',
  error: null,
  completed: [], // [{ executed, operationType, title, docUrl, message, warning? }]
};

const useDocsActionStore = create((set, get) => ({
  ...initialState,

  // Opens the review flow for a freshly returned pendingConfirmation.
  openConfirmation: (source, pendingConfirmation) =>
    set(
      pendingConfirmation
        ? { source, pendingConfirmation, status: 'awaiting', error: null, completed: [] }
        : { ...initialState }
    ),

  startSyncing: () => set({ status: 'syncing', error: null }),

  // Records an approve/skip result and advances to the next queued change (if any).
  recordResult: (result) => {
    const next = result?.nextConfirmation || null;
    set({
      completed: [...get().completed, {
        executed: Boolean(result?.executed),
        operationType: result?.operationType || null,
        title: result?.title || result?.targetDocTitle || null,
        docUrl: result?.docUrl || null,
        message: result?.message || '',
        ...(result?.warning ? { warning: result.warning } : {}),
      }],
      pendingConfirmation: next,
      status: next ? 'awaiting' : 'idle',
      error: null,
    });
  },

  setSyncError: (error) => set({ status: 'error', error }),

  // Expired/used tokens cannot be retried: drop the pending change.
  dropPending: (error = null) => set({ pendingConfirmation: null, status: 'idle', error }),

  clearCompleted: () => set({ completed: [] }),

  reset: () => set({ ...initialState }),
}));

export default useDocsActionStore;
