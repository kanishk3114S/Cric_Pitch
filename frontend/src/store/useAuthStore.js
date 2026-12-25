// src/store/useAuthStore.js
// Who is signed in. The session itself is an HttpOnly cookie this code cannot read;
// the store only mirrors GET /api/v1/auth/me.

import { create } from 'zustand';
import { fetchCurrentUser, getGoogleSignInUrl, logoutUser } from '../services/api.js';
import { clearWorkspace, restoreWorkspaceSnapshot, saveWorkspaceSnapshot } from '../utils/workspaceSnapshot.js';

const signedOut = { user: null, isAuthenticated: false, hasDocsScope: false };

const useAuthStore = create((set, get) => ({
  ...signedOut,
  isCheckingAuth: true,
  isSigningOut: false,
  authError: null, // message to show the user, or null

  /** Asks the backend who is signed in. Called on boot and by "Try again". */
  hydrate: async () => {
    set({ isCheckingAuth: true });
    try {
      const user = await fetchCurrentUser();
      if (user) restoreWorkspaceSnapshot(user.sub);
      set({ user, isAuthenticated: Boolean(user), hasDocsScope: Boolean(user?.hasDocsScope), isCheckingAuth: false });
    } catch (err) {
      set({ ...signedOut, isCheckingAuth: false, authError: err.message });
    }
  },

  setAuthError: (authError) => set({ authError }),

  /** The backend reported that Docs access is gone (revoked, expired or never granted). */
  markDocsDisconnected: () => set((s) => ({ hasDocsScope: false, user: s.user && { ...s.user, hasDocsScope: false } })),

  /** Leaves for Google, keeping drafts and results for the return trip. */
  signIn: ({ redirectTo, connectDocs } = {}) => {
    saveWorkspaceSnapshot(get().user?.sub || null);
    window.location.assign(getGoogleSignInUrl({ redirectTo, connectDocs }));
  },

  /** @returns {Promise<boolean>} true once the session cookie has been cleared */
  logout: async () => {
    if (get().isSigningOut) return false;
    set({ isSigningOut: true, authError: null });
    try {
      await logoutUser();
      clearWorkspace();
      set({ ...signedOut, isSigningOut: false });
      return true;
    } catch (err) {
      // Only the server can clear the cookie, so do not pretend to be signed out.
      set({ isSigningOut: false, authError: `You are still signed in. ${err.message}` });
      return false;
    }
  },
}));

export default useAuthStore;
