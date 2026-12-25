import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import axios, { AxiosError } from 'axios';
import { exportToPDF, fetchCurrentUser, generateScript, getGoogleSignInUrl, logoutUser, needsDocsAccess, needsSignIn } from '../src/services/api.js';
import useAuthStore from '../src/store/useAuthStore.js';
import useDraftStore from '../src/store/useDraftStore.js';
import useDocsActionStore from '../src/store/useDocsActionStore.js';
import useScriptStore from '../src/store/useScriptStore.js';
import { restoreWorkspaceSnapshot, saveWorkspaceSnapshot } from '../src/utils/workspaceSnapshot.js';
import { readAuthError } from '../src/utils/authErrors.js';

const USER = { sub: 'user-a', email: 'a@example.com', name: 'Asha', picture: null, role: 'creator', hasDocsScope: true };

// Answers every request the app's axios instance makes, and records it.
const realRequest = axios.Axios.prototype.request;
let calls;
let reply;

function installAdapter() {
  axios.Axios.prototype.request = function request(config) {
    return realRequest.call(this, {
      ...config,
      adapter: async (resolved) => {
        calls.push(resolved);
        const { status = 200, data, networkError } = reply(resolved);
        if (networkError) throw new AxiosError('Network Error', 'ERR_NETWORK', resolved);
        const response = { status, data, headers: {}, config: resolved, statusText: '' };
        if (status >= 400) throw new AxiosError(`HTTP ${status}`, 'ERR_BAD_REQUEST', resolved, null, response);
        return response;
      },
    });
  };
}

const authError = (status, errorType) => () => ({ status, data: { success: false, error: 'Please sign in.', errorType, retryable: false } });

beforeEach(() => {
  calls = [];
  const items = new Map();
  globalThis.sessionStorage = {
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => items.set(k, v),
    removeItem: (k) => items.delete(k),
  };
  useAuthStore.setState(useAuthStore.getInitialState());
  useDraftStore.getState().reset();
  useScriptStore.getState().reset();
  useDocsActionStore.getState().reset();
  installAdapter();
});

afterEach(() => {
  axios.Axios.prototype.request = realRequest;
  delete globalThis.sessionStorage;
});

describe('API session handling', () => {
  it('sends the session cookie and CSRF header with every request', async () => {
    reply = () => ({ data: { authenticated: false, user: null } });
    await fetchCurrentUser();
    await logoutUser();
    assert.equal(calls.length, 2);
    for (const c of calls) {
      assert.equal(c.withCredentials, true);
      assert.equal(c.headers.get('X-Requested-With'), 'XMLHttpRequest');
    }
    assert.deepEqual(JSON.parse(calls[1].data), {});
  });

  it('classifies 401 as "sign in" and a missing Docs scope as "grant access"', async () => {
    reply = authError(401, 'AUTH_REQUIRED');
    await assert.rejects(() => generateScript({ topic: 't' }), (err) => {
      assert.equal(needsSignIn(err), true);
      assert.equal(needsDocsAccess(err), false);
      assert.equal(err.retryable, false);
      assert.match(err.actionHint, /prompt is kept/);
      return true;
    });
    reply = authError(403, 'GOOGLE_DOCS_AUTH_REQUIRED');
    await assert.rejects(() => generateScript({ topic: 't' }), (err) => needsDocsAccess(err) && !needsSignIn(err));
    assert.equal(needsSignIn(null), false);
  });

  it('reads JSON errors that arrive as a Blob from the PDF export', async () => {
    reply = () => ({ status: 401, data: new Blob([JSON.stringify({ error: 'Please sign in.', errorType: 'AUTH_REQUIRED' })]) });
    await assert.rejects(() => exportToPDF({}), (err) => needsSignIn(err) && err.message === 'Please sign in.');
  });

  it('builds sign-in links that return to the current view', () => {
    assert.equal(getGoogleSignInUrl({ redirectTo: '/script' }), '/api/v1/auth/google?redirectTo=%2Fscript');
    assert.equal(getGoogleSignInUrl({ redirectTo: '/research', connectDocs: true }), '/api/v1/auth/google?redirectTo=%2Fresearch&mode=connect-docs');
  });

  it('maps callback flags to copy and never echoes unknown ones', () => {
    assert.equal(readAuthError('?x=1'), null);
    assert.match(readAuthError('?authError=access_denied'), /cancelled/);
    assert.doesNotMatch(readAuthError('?authError=%3Cscript%3E'), /script>/);
    assert.equal(typeof readAuthError('?authError=constructor'), 'string');
  });
});

describe('useAuthStore', () => {
  it('starts in the checking state and hydrates a signed-in user', async () => {
    assert.equal(useAuthStore.getState().isCheckingAuth, true);
    reply = () => ({ data: { authenticated: true, user: USER } });
    await useAuthStore.getState().hydrate();
    const s = useAuthStore.getState();
    assert.deepEqual([s.isCheckingAuth, s.isAuthenticated, s.hasDocsScope, s.user.name], [false, true, true, 'Asha']);
  });

  it('hydrates to signed out without an error for a guest', async () => {
    reply = () => ({ data: { authenticated: false, user: null } });
    await useAuthStore.getState().hydrate();
    const s = useAuthStore.getState();
    assert.deepEqual([s.isCheckingAuth, s.isAuthenticated, s.user, s.authError], [false, false, null, null]);
  });

  it('fails closed with a message when the backend is unreachable', async () => {
    reply = () => ({ networkError: true });
    await useAuthStore.getState().hydrate();
    const s = useAuthStore.getState();
    assert.equal(s.isAuthenticated, false);
    assert.equal(s.isCheckingAuth, false);
    assert.match(s.authError, /Cannot connect/);
  });

  it('marks Docs as disconnected without signing out', () => {
    useAuthStore.setState({ user: USER, isAuthenticated: true, hasDocsScope: true });
    useAuthStore.getState().markDocsDisconnected();
    const s = useAuthStore.getState();
    assert.deepEqual([s.isAuthenticated, s.hasDocsScope, s.user.hasDocsScope], [true, false, false]);
  });

  it('clears the workspace on logout', async () => {
    useAuthStore.setState({ user: USER, isAuthenticated: true });
    useScriptStore.setState({ script: { title: 'Private' } });
    useDraftStore.getState().setScriptDraft({ topic: 'Private' });
    reply = () => ({ data: { success: true } });
    assert.equal(await useAuthStore.getState().logout(), true);
    assert.equal(useAuthStore.getState().isAuthenticated, false);
    assert.equal(useScriptStore.getState().script, null);
    assert.equal(useDraftStore.getState().script.topic, '');
  });

  it('stays signed in when logout fails, because the cookie still exists', async () => {
    useAuthStore.setState({ user: USER, isAuthenticated: true });
    reply = () => ({ networkError: true });
    assert.equal(await useAuthStore.getState().logout(), false);
    const s = useAuthStore.getState();
    assert.equal(s.isAuthenticated, true);
    assert.match(s.authError, /still signed in/);
  });
});

describe('Workspace snapshot across the Google redirect', () => {
  const seed = () => {
    useDraftStore.getState().setScriptDraft({ topic: 'Gabba', points: ['Pant'] });
    useScriptStore.setState({ script: { title: 'Siege' } });
    useDocsActionStore.getState().openConfirmation('script', { confirmationToken: 'tok' });
  };
  const wipe = () => {
    useDraftStore.getState().reset();
    useScriptStore.getState().reset();
    useDocsActionStore.getState().reset();
  };

  it('restores drafts, results and the pending approval once for the same person', () => {
    seed();
    saveWorkspaceSnapshot('user-a');
    wipe();
    assert.equal(restoreWorkspaceSnapshot('user-a'), true);
    assert.equal(useDraftStore.getState().script.topic, 'Gabba');
    assert.equal(useScriptStore.getState().script.title, 'Siege');
    assert.equal(useDocsActionStore.getState().pendingConfirmation.confirmationToken, 'tok');
    assert.equal(restoreWorkspaceSnapshot('user-a'), false);
  });

  it('discards the snapshot when a different account comes back', () => {
    seed();
    saveWorkspaceSnapshot('user-a');
    wipe();
    assert.equal(restoreWorkspaceSnapshot('user-b'), false);
    assert.equal(useDraftStore.getState().script.topic, '');
    assert.equal(useScriptStore.getState().script, null);
    assert.equal(restoreWorkspaceSnapshot('user-a'), false);
  });

  it('keeps only the draft for a visitor who was signed out', () => {
    seed();
    saveWorkspaceSnapshot(null);
    wipe();
    assert.equal(restoreWorkspaceSnapshot('user-b'), true);
    assert.equal(useDraftStore.getState().script.topic, 'Gabba');
    assert.equal(useScriptStore.getState().script, null);
  });
});
