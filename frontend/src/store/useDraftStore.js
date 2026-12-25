// src/store/useDraftStore.js
// What the creator has typed into each brief. Kept outside the views so it survives
// moving between screens and the round trip to Google sign-in.

import { create } from 'zustand';

const initialState = () => ({
  research: { topic: '', angles: '', length: 500, includeMedia: true },
  script: { topic: '', points: [] },
});

const useDraftStore = create((set) => ({
  ...initialState(),
  setResearchDraft: (patch) => set((s) => ({ research: { ...s.research, ...patch } })),
  setScriptDraft: (patch) => set((s) => ({ script: { ...s.script, ...patch } })),
  reset: () => set(initialState()),
}));

export default useDraftStore;
