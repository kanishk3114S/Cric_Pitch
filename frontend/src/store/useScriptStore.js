import { create } from 'zustand';

const useScriptStore = create((set) => ({
  // The generated script project (null until generated)
  script: null,

  // Loading state while writing voice & teleprompter copy are generating
  isLoading: false,

  // Error message if generation fails
  error: null,

  // Agentic run metadata (tool trace, summary, notices) — null for deterministic runs
  agentRun: null,

  // Actions
  setScript: (script) => set((state) => ({ script, error: null, isLoading: script ? false : state.isLoading })),
  setLoading: (isLoading) => set({ isLoading }),
  setError: (error) => set({ error, isLoading: false }),
  setAgentRun: (agentRun) => set({ agentRun: agentRun || null }),
  reset: () => set({ script: null, isLoading: false, error: null, agentRun: null }),
}));

export default useScriptStore;
