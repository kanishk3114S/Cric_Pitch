import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import api, {
  confirmDocsAction,
  splitResearchPayload,
  splitScriptPayload,
  normalizeApiError,
  CONFIRM_TIMEOUT_MS,
  GENERATION_TIMEOUT_MS,
} from '../src/services/api.js';
import useDocsActionStore from '../src/store/useDocsActionStore.js';
import useResearchStore from '../src/store/useResearchStore.js';
import useScriptStore from '../src/store/useScriptStore.js';
import { containsDocsInstruction, hasDocsIntent, buildPreContext } from '../src/utils/docsIntent.js';

const TOKEN = 'tok_abcdefghijklmnopqrstuvwxyz012345';

const pending = (overrides = {}) => ({
  confirmationToken: TOKEN,
  expiresAt: new Date(Date.now() + 60_000).toISOString(),
  toolName: 'gdocs_create_doc',
  operationType: 'CREATE',
  isDestructive: false,
  targetDocTitle: 'Stokes 135* — Research Dossier',
  documentId: null,
  preview: { summary: 'Create a new Google Doc.', contentToWrite: '# Heading', charCountWrite: 9, truncated: false },
  queueLength: 1,
  remainingAfterThis: 0,
  ...overrides,
});

// Replaces the axios transport so requests never leave the process.
function stubAdapter(handler) {
  const calls = [];
  api.defaults.adapter = async (config) => {
    calls.push(config);
    return handler(config);
  };
  return calls;
}

function httpError(config, status, data) {
  const err = new Error(`Request failed with status code ${status}`);
  err.config = config;
  err.response = { status, data, headers: {}, config };
  return err;
}

describe('Google Docs confirmation API client', () => {
  const originalAdapter = api.defaults.adapter;
  afterEach(() => {
    api.defaults.adapter = originalAdapter;
  });

  it('posts token + approved flag to /agent/confirm-action with its own timeout', async () => {
    const calls = stubAdapter((config) => ({
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
      data: { success: true, data: { executed: true, operationType: 'CREATE', docUrl: 'https://docs.google.com/document/d/x/edit', nextConfirmation: null } },
    }));

    const result = await confirmDocsAction(TOKEN, true);
    assert.equal(result.executed, true);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, '/agent/confirm-action');
    assert.equal(calls[0].method, 'post');
    assert.equal(calls[0].timeout, CONFIRM_TIMEOUT_MS);
    assert.deepEqual(JSON.parse(calls[0].data), { confirmationToken: TOKEN, approved: true });
  });

  it('only approves on a literal true (anything else is a skip)', async () => {
    const calls = stubAdapter((config) => ({
      status: 200, statusText: 'OK', headers: {}, config,
      data: { success: true, data: { executed: false, nextConfirmation: null } },
    }));
    await confirmDocsAction(TOKEN, 'yes');
    assert.equal(JSON.parse(calls[0].data).approved, false);
  });

  it('rejects a missing token without making a request', async () => {
    const calls = stubAdapter(() => {
      throw new Error('should not be called');
    });
    await assert.rejects(() => confirmDocsAction('', true), (err) => err.name === 'ApiError');
    assert.equal(calls.length, 0);
  });

  it('surfaces the structured CONFIRMATION_EXPIRED error from the backend', async () => {
    stubAdapter((config) => {
      throw httpError(config, 404, {
        success: false,
        error: 'This Google Docs confirmation has expired or was already used.',
        errorType: 'CONFIRMATION_EXPIRED',
        retryable: false,
      });
    });
    await assert.rejects(
      () => confirmDocsAction(TOKEN, true),
      (err) => err.name === 'ApiError' && err.errorType === 'CONFIRMATION_EXPIRED' && err.statusCode === 404 && err.retryable === false
    );
  });

  it('turns an unexpected success-less body into an ApiError', async () => {
    stubAdapter((config) => ({ status: 200, statusText: 'OK', headers: {}, config, data: { success: false, message: 'nope' } }));
    await assert.rejects(() => confirmDocsAction(TOKEN, false), (err) => err.name === 'ApiError' && err.message === 'nope');
  });

  it('uses the real request timeout in the timeout message', () => {
    const err = normalizeApiError({ code: 'ECONNABORTED', message: 'timeout exceeded', config: { timeout: GENERATION_TIMEOUT_MS } });
    assert.equal(err.errorType, 'TIMEOUT');
    assert.ok(err.message.includes('240 seconds'), err.message);
  });

  it('falls back to Docs-specific hints when the backend sends only an errorType', () => {
    const err = normalizeApiError({ response: { status: 401, data: { error: 'invalid_grant', errorType: 'GOOGLE_AUTH_EXPIRED' } } });
    assert.match(err.actionHint, /Grant Docs Access/);
    assert.equal(err.retryable, false);
  });
});

describe('Generation payload splitting (backward compatible)', () => {
  it('reads the deterministic { dossier } shape', () => {
    const out = splitResearchPayload({ dossier: { topic: 'T' } });
    assert.deepEqual(out, { dossier: { topic: 'T' }, agent: null, pendingConfirmation: null });
  });

  it('reads a legacy bare dossier', () => {
    const out = splitResearchPayload({ topic: 'T', synthesizedReport: {} });
    assert.equal(out.dossier.topic, 'T');
    assert.equal(out.agent, null);
  });

  it('reads an agentic docs-only research response with a pending change', () => {
    const out = splitResearchPayload({ dossier: null, agent: { mode: 'agentic' }, pendingConfirmation: pending() });
    assert.equal(out.dossier, null);
    assert.equal(out.agent.mode, 'agentic');
    assert.equal(out.pendingConfirmation.confirmationToken, TOKEN);
  });

  it('drops a malformed pendingConfirmation', () => {
    assert.equal(splitResearchPayload({ dossier: {}, pendingConfirmation: { operationType: 'CREATE' } }).pendingConfirmation, null);
    assert.equal(splitResearchPayload(null).dossier, null);
  });

  it('strips agent keys from an agentic script response', () => {
    const out = splitScriptPayload({
      sections: { intro: 'a', main: 'b', outro: 'c' },
      wordCount: 3,
      scriptGenerated: true,
      agent: { mode: 'agentic' },
      pendingConfirmation: pending({ operationType: 'APPEND' }),
    });
    assert.deepEqual(Object.keys(out.script).sort(), ['sections', 'wordCount']);
    assert.equal(out.pendingConfirmation.operationType, 'APPEND');
  });

  it('keeps the deterministic script shape and handles docs-only runs', () => {
    assert.equal(splitScriptPayload({ sections: { intro: 'a' } }).script.sections.intro, 'a');
    const docsOnly = splitScriptPayload({ scriptGenerated: false, agent: { mode: 'agentic' }, pendingConfirmation: null });
    assert.equal(docsOnly.script, null);
    assert.equal(docsOnly.agent.mode, 'agentic');
  });
});

describe('useDocsActionStore', () => {
  beforeEach(() => useDocsActionStore.getState().reset());

  it('opens a confirmation and resets history', () => {
    useDocsActionStore.setState({ completed: [{ executed: true }] });
    useDocsActionStore.getState().openConfirmation('research', pending());
    const s = useDocsActionStore.getState();
    assert.equal(s.status, 'awaiting');
    assert.equal(s.source, 'research');
    assert.equal(s.completed.length, 0);
  });

  it('opening with no confirmation resets to idle', () => {
    useDocsActionStore.getState().openConfirmation('script', null);
    const s = useDocsActionStore.getState();
    assert.equal(s.status, 'idle');
    assert.equal(s.pendingConfirmation, null);
  });

  it('advances through chained confirmations and records outcomes', () => {
    const store = useDocsActionStore.getState();
    store.openConfirmation('script', pending({ queueLength: 2 }));
    store.startSyncing();
    assert.equal(useDocsActionStore.getState().status, 'syncing');

    const next = pending({ confirmationToken: `${TOKEN}_2`, operationType: 'DELETE_DOC', isDestructive: true });
    useDocsActionStore.getState().recordResult({ executed: true, operationType: 'CREATE', title: 'Doc', docUrl: 'https://docs.google.com/x', message: 'Created', nextConfirmation: next });
    let s = useDocsActionStore.getState();
    assert.equal(s.status, 'awaiting');
    assert.equal(s.pendingConfirmation.operationType, 'DELETE_DOC');
    assert.equal(s.completed.length, 1);

    useDocsActionStore.getState().recordResult({ executed: false, operationType: 'DELETE_DOC', targetDocTitle: 'Old', message: 'Skipped', nextConfirmation: null });
    s = useDocsActionStore.getState();
    assert.equal(s.status, 'idle');
    assert.equal(s.pendingConfirmation, null);
    assert.deepEqual(s.completed.map((c) => c.executed), [true, false]);
    assert.equal(s.completed[1].title, 'Old');
    assert.equal(s.completed[1].docUrl, null);
  });

  it('keeps the pending change on a retryable error and drops it when expired', () => {
    const store = useDocsActionStore.getState();
    store.openConfirmation('research', pending());
    store.setSyncError({ message: 'Quota', errorType: 'GOOGLE_QUOTA_EXCEEDED' });
    let s = useDocsActionStore.getState();
    assert.equal(s.status, 'error');
    assert.ok(s.pendingConfirmation, 'pending change kept for retry');

    useDocsActionStore.getState().dropPending({ errorType: 'CONFIRMATION_EXPIRED' });
    s = useDocsActionStore.getState();
    assert.equal(s.pendingConfirmation, null);
    assert.equal(s.status, 'idle');
  });
});

describe('agentRun on workspace stores', () => {
  it('stores and resets agent metadata', () => {
    useResearchStore.getState().setAgentRun({ mode: 'agentic' });
    useScriptStore.getState().setAgentRun({ mode: 'agentic' });
    assert.equal(useResearchStore.getState().agentRun.mode, 'agentic');
    useResearchStore.getState().reset();
    useScriptStore.getState().reset();
    assert.equal(useResearchStore.getState().agentRun, null);
    assert.equal(useScriptStore.getState().agentRun, null);
  });
});

describe('Client-side Docs intent helpers', () => {
  it('detects Docs instructions without matching "documentary"', () => {
    assert.equal(containsDocsInstruction('Save the final dossier to a new Google Doc'), true);
    assert.equal(containsDocsInstruction('Append this to my existing doc'), true);
    assert.equal(containsDocsInstruction('The documentary arc of the 2011 final'), false);
    assert.equal(containsDocsInstruction(''), false);
    assert.equal(hasDocsIntent(['Kohli 82*', 'read my research notes from Google Docs']), true);
    assert.equal(hasDocsIntent(['Kohli 82*', 'Rauf over']), false);
  });

  it('keeps Docs lines even when there are more than 5 angles', () => {
    const text = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'Save the final dossier to a new Google Doc', '', '  '].join('\n');
    const out = buildPreContext(text);
    assert.deepEqual(out, ['a1', 'a2', 'a3', 'a4', 'a5', 'Save the final dossier to a new Google Doc']);
    assert.ok(out.length <= 8, 'never exceeds the backend limit of 8');
  });

  it('caps Docs instruction lines at 2', () => {
    const lines = ['save to google docs 1', 'save to google docs 2', 'save to google docs 3'];
    assert.equal(buildPreContext(lines.join('\n')).length, 2);
  });
});
