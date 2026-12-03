// src/store/useResearchStore.js
// Zustand store — our global in-memory state.
// Think of this as React's useState but shared across ALL components.
// No database, no localStorage — pure ephemeral RAM state.

import { create } from 'zustand';

const useResearchStore = create((set) => ({
  // ── State ───────────────────────────────────────────────────────────────

  // The compiled research dossier returned from the agent (null until generated)
  dossier: null,

  // Loading state while the agent is running
  isLoading: false,

  // Any error message to show to the user
  error: null,

  // Agentic run metadata (tool trace, summary, notices) — null for deterministic runs
  agentRun: null,

  // ── Actions ─────────────────────────────────────────────────────────────

  // Save the dossier when the agent returns it
  setDossier: (dossier) => set((state) => ({ dossier, error: null, isLoading: dossier ? false : state.isLoading })),

  // Track loading state
  setLoading: (isLoading) => set({ isLoading }),

  // Save error messages
  setError: (error) => set({ error, isLoading: false }),

  // Save agentic run metadata returned by the backend
  setAgentRun: (agentRun) => set({ agentRun: agentRun || null }),

  // Clear everything (start fresh)
  reset: () => set({ dossier: null, isLoading: false, error: null, agentRun: null }),
}));

export default useResearchStore;
