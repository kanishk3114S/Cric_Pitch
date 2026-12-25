// src/utils/workspaceSnapshot.js
// Google sign-in is a full-page redirect that would wipe in-memory state. Just before
// leaving, the drafts, results and any pending Docs approval are parked in this tab's
// sessionStorage, then restored once and removed when the same person comes back.

import useDraftStore from '../store/useDraftStore.js';
import useResearchStore from '../store/useResearchStore.js';
import useScriptStore from '../store/useScriptStore.js';
import useDocsActionStore from '../store/useDocsActionStore.js';

const KEY = 'cricpitch-workspace';
const MAX_AGE_MS = 30 * 60 * 1000;

export function saveWorkspaceSnapshot(ownerSub = null) {
  const { research, script } = useDraftStore.getState();
  const snapshot = { savedAt: Date.now(), ownerSub, drafts: { research, script } };
  if (ownerSub) {
    const r = useResearchStore.getState();
    const s = useScriptStore.getState();
    const d = useDocsActionStore.getState();
    snapshot.results = {
      research: { dossier: r.dossier, agentRun: r.agentRun },
      script: { script: s.script, agentRun: s.agentRun },
      docs: d.pendingConfirmation ? { source: d.source, pendingConfirmation: d.pendingConfirmation } : null,
    };
  }
  try {
    sessionStorage.setItem(KEY, JSON.stringify(snapshot));
  } catch {
    // Storage full or blocked: signing in still works, the draft just is not kept.
  }
}

export function clearWorkspaceSnapshot() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Storage blocked: nothing was saved
  }
}

/** Restores a snapshot for `userSub`. Another person's snapshot is discarded. */
export function restoreWorkspaceSnapshot(userSub) {
  let snapshot;
  try {
    snapshot = JSON.parse(sessionStorage.getItem(KEY));
  } catch {
    snapshot = null;
  }
  clearWorkspaceSnapshot();
  if (!snapshot || Date.now() - snapshot.savedAt > MAX_AGE_MS) return false;
  if (snapshot.ownerSub && snapshot.ownerSub !== userSub) return false;

  useDraftStore.getState().setResearchDraft(snapshot.drafts?.research || {});
  useDraftStore.getState().setScriptDraft(snapshot.drafts?.script || {});
  const { research, script, docs } = snapshot.results || {};
  if (research) useResearchStore.setState({ dossier: research.dossier || null, agentRun: research.agentRun || null });
  if (script) useScriptStore.setState({ script: script.script || null, agentRun: script.agentRun || null });
  if (docs) useDocsActionStore.getState().openConfirmation(docs.source, docs.pendingConfirmation);
  return true;
}

/** Removes everything the signed-in person created from this tab. */
export function clearWorkspace() {
  clearWorkspaceSnapshot();
  useDraftStore.getState().reset();
  useResearchStore.getState().reset();
  useScriptStore.getState().reset();
  useDocsActionStore.getState().reset();
}
