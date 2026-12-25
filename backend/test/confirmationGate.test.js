import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.NODE_ENV = 'test';

// The node:test runner reads each test file's stdout as its result stream. Heavy
// request/agent logging (with emoji) on stdout occasionally corrupts that stream
// ("Unable to deserialize cloned data"), so route informational logs to stderr here.
for (const method of ['log', 'info', 'debug']) {
  console[method] = (...args) => process.stderr.write(`${args.map(String).join(' ')}\n`);
}

const { InMemoryTransport } = await import('@modelcontextprotocol/sdk/inMemory.js');
const { app } = await import('../server.js');
const { createGoogleDocsHandlers } = await import('../mcp/googleDocsTools.js');
const { buildGoogleDocsMcpServer } = await import('../mcp/googleDocsMcpServer.js');
const { __setMcpTransportFactoryForTests } = await import('../mcp/mcpClient.js');
const { createPendingConfirmation, resolvePendingActions, resolveConfirmation } = await import('../agents/docsActionGate.js');
const { __clearConfirmationStore, savePendingActions, peekPendingActions, sweepExpired } = await import('../agents/confirmationStore.js');
const { classifyError } = await import('../middleware/errorClassifier.js');
const { validateConfirmActionInput, validateResearchInput, validateScriptInput } = await import('../middleware/validator.js');
const { makeDoc, createMockGoogle } = await import('./helpers/mockGoogle.js');
const { authHeaders } = await import('./helpers/authSession.js');

const OWNER = { sub: 'google-user-a' };
const docsAuth = { accessToken: 'test-access-token-a' };

const DOC_ID = 'stokesDoc_ABCDEFGHIJ';
const stokesDoc = () => makeDoc(DOC_ID, 'Stokes Script', [
  { text: 'PART 1: INTRO (THE HOOK & STAKES)', style: 'HEADING_2' },
  { text: 'Saal tha 2019...' },
  { text: 'PART 3: OUTRO (THE CLIMAX & LEGACY)', style: 'HEADING_2' },
  { text: 'Aur Headingley amar ho gaya.' },
]);

/** Adapts a gdocs_read_doc-style read using the real handler + mock googleapis. */
async function readVia(mock, documentId) {
  const handlers = createGoogleDocsHandlers({ docs: mock.docs, drive: mock.drive });
  return handlers.gdocs_read_doc({ documentId });
}

beforeEach(() => __clearConfirmationStore());

describe('Confirmation gate: previews for every operation type', () => {
  it('builds exact, color-codable previews and flags destructive operations', async () => {
    const mock = createMockGoogle({ documents: { [DOC_ID]: stokesDoc() } });
    const { actions, notices } = await resolvePendingActions({
      queued: [
        { name: 'gdocs_create_doc', args: { insertGeneratedOutput: true } },
        { name: 'gdocs_append_text', args: { documentId: DOC_ID, text: 'Naya outro' } },
        { name: 'gdocs_replace_text', args: { documentId: DOC_ID, findText: 'Saal tha 2019', replaceText: 'Saal aata hai 2019' } },
        { name: 'gdocs_delete_range', args: { documentId: DOC_ID, sectionHeading: 'PART 3: OUTRO' } },
        { name: 'gdocs_delete_doc', args: { documentId: DOC_ID } },
      ],
      generatedMarkdown: '# Script\nBody',
      outputLabel: 'script',
      defaultTitle: 'Stokes — Hinglish Script',
      readDoc: (id) => readVia(mock, id),
    });

    assert.deepEqual(notices, []);
    assert.deepEqual(actions.map((a) => a.operationType), ['CREATE', 'APPEND', 'UPDATE', 'DELETE_CONTENT', 'DELETE_DOC']);
    assert.deepEqual(actions.map((a) => a.isDestructive), [false, false, false, true, true]);

    const [create, append, update, delRange, delDoc] = actions;
    assert.equal(create.targetDocTitle, 'Stokes — Hinglish Script');
    assert.equal(create.preview.contentToWrite, 'Script\nBody');
    assert.equal(append.targetDocTitle, 'Stokes Script');
    assert.equal(update.preview.occurrences, 1);
    assert.equal(update.preview.contentToRemove, 'Saal tha 2019');
    assert.equal(delRange.preview.contentToRemove, 'PART 3: OUTRO (THE CLIMAX & LEGACY)\nAur Headingley amar ho gaya.');
    assert.match(delDoc.preview.summary, /Trash/);
    assert.equal(mock.calls.batchUpdate.length + mock.calls.filesUpdate.length, 0, 'previews never mutate');
  });

  it('pins expectedText for index-range deletions and skips unknown docs / missing sections with notices', async () => {
    const mock = createMockGoogle({ documents: { [DOC_ID]: stokesDoc() } });
    const { actions, notices } = await resolvePendingActions({
      queued: [
        { name: 'gdocs_delete_range', args: { documentId: DOC_ID, startIndex: 1, endIndex: 5 } },
        { name: 'gdocs_delete_doc', args: { documentId: 'ghostDoc_1234567' } },
        { name: 'gdocs_delete_range', args: { documentId: DOC_ID, sectionHeading: 'Bonus chapter' } },
        { name: 'gdocs_create_doc', args: { title: 'No content' } },
      ],
      generatedMarkdown: null,
      outputLabel: 'script',
      defaultTitle: 'x',
      readDoc: (id) => readVia(mock, id),
    });
    assert.equal(actions.length, 1);
    assert.equal(actions[0].args.expectedText, 'PART');
    assert.equal(notices.length, 3);
    assert.ok(notices.some((n) => /not found/.test(n)));
    assert.ok(notices.some((n) => /Bonus chapter/.test(n)));
    assert.ok(notices.some((n) => /no script was generated/.test(n)));
  });

  it('treats overwriting more than half of a doc as destructive', async () => {
    const mock = createMockGoogle({ documents: { [DOC_ID]: makeDoc(DOC_ID, 'Short', [{ text: 'PART 1', style: 'HEADING_2' }, { text: 'x'.repeat(200) }]) } });
    const { actions } = await resolvePendingActions({
      queued: [{ name: 'gdocs_replace_text', args: { documentId: DOC_ID, sectionHeading: 'PART 1', replaceText: 'new' } }],
      generatedMarkdown: null, outputLabel: 'script', defaultTitle: 'x', readDoc: (id) => readVia(mock, id),
    });
    assert.equal(actions[0].isDestructive, true);
  });

  it('replaces a title-only stub in gdocs_create_doc with the generated output and says so', async () => {
    const generated = `# Stokes 135*\n${'Grounded dossier body. '.repeat(40)}`;
    const { actions } = await resolvePendingActions({
      queued: [{ name: 'gdocs_create_doc', args: { title: 'Stokes Dossier', content: 'Ben Stokes 135* Headingley 2019: Research Dossier' } }],
      generatedMarkdown: generated, outputLabel: 'research dossier', defaultTitle: 'x', readDoc: async () => null,
    });
    assert.equal(actions[0].args.content, generated);
    assert.equal(actions[0].preview.charCountWrite, generated.length);
    assert.match(actions[0].preview.warning, /replaced with the full research dossier/);
  });

  it('keeps model-written create content when it is substantial or nothing was generated', async () => {
    const long = 'Notes. '.repeat(120);
    const { actions } = await resolvePendingActions({
      queued: [
        { name: 'gdocs_create_doc', args: { title: 'Long', content: long } },
        { name: 'gdocs_create_doc', args: { title: 'Short', content: 'Just a note' } },
      ],
      generatedMarkdown: null, outputLabel: 'script', defaultTitle: 'x', readDoc: async () => null,
    });
    assert.equal(actions[0].args.content, long);
    assert.equal(actions[1].args.content, 'Just a note');
    assert.equal(actions[1].preview.warning, undefined);

    const withGenerated = await resolvePendingActions({
      queued: [{ name: 'gdocs_create_doc', args: { title: 'Long', content: long } }],
      generatedMarkdown: '# Script\nBody', outputLabel: 'script', defaultTitle: 'x', readDoc: async () => null,
    });
    assert.equal(withGenerated.actions[0].args.content, long);
  });

  it('uses the generated output when the user explicitly asked to save it, even over a long model rewrite', async () => {
    const mock = createMockGoogle({ documents: { [DOC_ID]: stokesDoc() } });
    const rewrite = 'My own summary of the dossier. '.repeat(60);
    const { actions } = await resolvePendingActions({
      queued: [
        { name: 'gdocs_create_doc', args: { title: 'Dossier', content: rewrite } },
        { name: 'gdocs_append_text', args: { documentId: DOC_ID, text: 'Reviewed.' } },
      ],
      generatedMarkdown: '# Dossier\nGrounded body',
      outputLabel: 'research dossier',
      defaultTitle: 'x',
      saveGeneratedRequested: true,
      readDoc: (id) => readVia(mock, id),
    });
    assert.equal(actions[0].args.content, '# Dossier\nGrounded body');
    assert.match(actions[0].preview.warning, /own draft was replaced/);
    // Only the first create/append carries the output; later changes stay as written.
    assert.equal(actions[1].args.text, 'Reviewed.');
  });

  it('applies an explicit save request to an append into an existing doc', async () => {
    const mock = createMockGoogle({ documents: { [DOC_ID]: stokesDoc() } });
    const { actions } = await resolvePendingActions({
      queued: [{ name: 'gdocs_append_text', args: { documentId: DOC_ID, text: 'Short recap.' } }],
      generatedMarkdown: '# Script\nBody',
      outputLabel: 'script',
      defaultTitle: 'x',
      saveGeneratedRequested: true,
      readDoc: (id) => readVia(mock, id),
    });
    assert.equal(actions[0].args.text, '# Script\nBody');
  });

  it('never substitutes generated output into a short append', async () => {
    const mock = createMockGoogle({ documents: { [DOC_ID]: stokesDoc() } });
    const { actions } = await resolvePendingActions({
      queued: [{ name: 'gdocs_append_text', args: { documentId: DOC_ID, text: 'Reviewed.' } }],
      generatedMarkdown: '# Script\nBody', outputLabel: 'script', defaultTitle: 'x', readDoc: (id) => readVia(mock, id),
    });
    assert.equal(actions[0].args.text, 'Reviewed.');
  });
});

describe('Confirmation gate: approve / reject semantics', () => {
  const action = (overrides = {}) => ({ toolName: 'gdocs_delete_doc', operationType: 'DELETE_DOC', isDestructive: true, documentId: DOC_ID, targetDocTitle: 'Stokes Script', args: { documentId: DOC_ID }, preview: {}, ...overrides });

  it('reject discards the change without calling MCP', async () => {
    const { token } = savePendingActions({ ownerSub: OWNER.sub, actions: [action()], state: { agent: 'script' } });
    let called = 0;
    const res = await resolveConfirmation({ user: OWNER, token, approved: false, callTool: async () => { called++; } });
    assert.equal(called, 0);
    assert.equal(res.executed, false);
    assert.equal(peekPendingActions(token), null);
  });

  it('approve executes exactly once; replaying the token fails with CONFIRMATION_NOT_FOUND', async () => {
    const { token } = savePendingActions({ ownerSub: OWNER.sub, actions: [action()], state: {} });
    const calls = [];
    const callTool = async (name, args) => { calls.push({ name, args }); return { documentId: DOC_ID, title: 'Stokes Script', url: 'https://docs.google.com/document/d/x/edit', message: 'Moved to Trash' }; };
    const res = await resolveConfirmation({ user: OWNER, token, approved: true, callTool });
    assert.equal(res.executed, true);
    assert.equal(res.docUrl, null, 'no "open" link for trashed docs');
    assert.deepEqual(calls, [{ name: 'gdocs_delete_doc', args: { documentId: DOC_ID } }]);
    await assert.rejects(() => resolveConfirmation({ user: OWNER, token, approved: true, callTool }), (e) => e.code === 'CONFIRMATION_NOT_FOUND' && e.statusCode === 404);
    assert.equal(calls.length, 1);
  });

  it('restores the pending change when execution fails so the user can retry or skip', async () => {
    const { token } = savePendingActions({ ownerSub: OWNER.sub, actions: [action()], state: {} });
    await assert.rejects(() => resolveConfirmation({ user: OWNER, token, approved: true, callTool: async () => { throw Object.assign(new Error('Google Docs gdocs_delete_doc failed: quota'), { statusCode: 429, provider: 'google' }); } }));
    assert.ok(peekPendingActions(token), 'entry restored after failure');
  });

  it('chains multiple queued mutations through nextConfirmation tokens', async () => {
    const { token } = savePendingActions({ ownerSub: OWNER.sub, actions: [action({ toolName: 'gdocs_create_doc', operationType: 'CREATE', isDestructive: false, args: { title: 'A', content: 'x' } }), action()], state: {} });
    const callTool = async () => ({ documentId: 'newDoc_1234567890', title: 'A', url: 'https://docs.google.com/document/d/newDoc_1234567890/edit', message: 'Created' });
    const first = await resolveConfirmation({ user: OWNER, token, approved: true, callTool });
    assert.equal(first.docUrl, 'https://docs.google.com/document/d/newDoc_1234567890/edit');
    assert.equal(first.nextConfirmation.operationType, 'DELETE_DOC');
    assert.equal(first.nextConfirmation.queueLength, 1);
    const second = await resolveConfirmation({ user: OWNER, token: first.nextConfirmation.confirmationToken, approved: false, callTool });
    assert.equal(second.executed, false);
    assert.equal(second.nextConfirmation, null);
  });

  it('expires entries after the TTL', () => {
    const { token } = savePendingActions({ ownerSub: OWNER.sub, actions: [action()], state: {}, ttlMs: 1 });
    sweepExpired(Date.now() + 10);
    assert.equal(peekPendingActions(token), null);
  });
});

describe('POST /api/v1/agent/confirm-action (Express → gate → MCP protocol → mocked googleapis)', () => {
  let server;
  let baseUrl;
  let mock;

  before(async () => {
    mock = createMockGoogle({ documents: { [DOC_ID]: stokesDoc() } });
    const handlers = createGoogleDocsHandlers({ docs: mock.docs, drive: mock.drive });
    await __setMcpTransportFactoryForTests(() => {
      const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
      buildGoogleDocsMcpServer(handlers).connect(serverSide);
      return clientSide;
    });
    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await __setMcpTransportFactoryForTests(null);
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  const post = (body) => fetch(`${baseUrl}/api/v1/agent/confirm-action`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
  });

  it('validates the request body', async () => {
    for (const body of [{}, { confirmationToken: 'short', approved: true }, { confirmationToken: 'a'.repeat(32), approved: 'yes' }]) {
      const res = await post(body);
      assert.equal(res.status, 400);
      assert.equal((await res.json()).errorType, 'VALIDATION_ERROR');
    }
  });

  it('returns 404 CONFIRMATION_EXPIRED for unknown tokens', async () => {
    const res = await post({ confirmationToken: 'a'.repeat(32), approved: true });
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.errorType, 'CONFIRMATION_EXPIRED');
    assert.ok(body.actionHint);
  });

  it('rejecting never touches Google Docs', async () => {
    const { pendingConfirmation } = await createPendingConfirmation({
      queued: [{ name: 'gdocs_delete_range', args: { documentId: DOC_ID, sectionHeading: 'outro' } }],
      generatedMarkdown: null, outputLabel: 'script', defaultTitle: 'x', state: { agent: 'script' }, ownerSub: OWNER.sub, docsAuth,
    });
    assert.equal(pendingConfirmation.operationType, 'DELETE_CONTENT');
    const before = mock.calls.batchUpdate.length;
    const res = await post({ confirmationToken: pendingConfirmation.confirmationToken, approved: false });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.executed, false);
    assert.equal(mock.calls.batchUpdate.length, before);
  });

  it('approving executes the queued MCP tool call and returns the doc link', async () => {
    const { pendingConfirmation } = await createPendingConfirmation({
      queued: [{ name: 'gdocs_create_doc', args: { insertGeneratedOutput: true } }],
      generatedMarkdown: '# Kohli 82*\nSochiye zara...', outputLabel: 'script', defaultTitle: 'Kohli 82* — Hinglish Script', state: { agent: 'script' }, ownerSub: OWNER.sub, docsAuth,
    });
    assert.equal(mock.calls.docsCreate.length, 0, 'nothing created before approval');

    const res = await post({ confirmationToken: pendingConfirmation.confirmationToken, approved: true });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.data.executed, true);
    assert.equal(body.data.operationType, 'CREATE');
    assert.equal(body.data.title, 'Kohli 82* — Hinglish Script');
    assert.equal(body.data.docUrl, 'https://docs.google.com/document/d/newDoc_1234567890/edit');
    assert.equal(mock.calls.docsCreate.length, 1);

    const replay = await post({ confirmationToken: pendingConfirmation.confirmationToken, approved: true });
    assert.equal(replay.status, 404);
    assert.equal(mock.calls.docsCreate.length, 1, 'replay never re-executes');
  });

  it('reports googleDocsMcp status in /api/v1/ready', async () => {
    const res = await fetch(`${baseUrl}/api/v1/ready`);
    const body = await res.json();
    assert.ok(['ready', 'missing_oauth_client'].includes(body.checks.googleDocsMcp));
  });
});

describe('Error classification for Google OAuth / Docs failures', () => {
  it('classifies invalid_grant as GOOGLE_AUTH_EXPIRED with a reconnect hint', () => {
    const c = classifyError(Object.assign(new Error('Google Docs gdocs_list_docs failed: invalid_grant: Token has been expired or revoked.'), { statusCode: 401, provider: 'google', reason: 'invalid_grant' }));
    assert.equal(c.errorType, 'GOOGLE_AUTH_EXPIRED');
    assert.equal(c.statusCode, 401);
    assert.match(c.actionHint, /Grant Docs Access/);
  });

  it('reports a switched-off Google API as a site setup problem, not a user permission problem', () => {
    const disabled = (name, host, reason) => classifyError(Object.assign(
      new Error(`Google Docs gdocs_create_doc failed: ${name} has not been used in project 123456 before or it is disabled. Enable it by visiting https://console.developers.google.com/apis/api/${host}/overview?project=123456 then retry.`),
      { statusCode: 403, provider: 'google', reason }
    ));
    for (const reason of ['accessNotConfigured', 'PERMISSION_DENIED', 'forbidden']) {
      const c = disabled('Google Docs API', 'docs.googleapis.com', reason);
      assert.deepEqual([c.statusCode, c.errorType, c.retryable], [503, 'GOOGLE_DOCS_UNAVAILABLE', true]);
      assert.match(c.message, /Google Docs API/);
      assert.doesNotMatch(`${c.message} ${c.actionHint}`, /123456|Grant Docs Access/);
    }
    assert.match(disabled('Google Drive API', 'drive.googleapis.com', 'accessNotConfigured').message, /Google Drive API/);
  });

  it('classifies missing docs, permission and quota errors distinctly from Gemini errors', () => {
    const g = (status, msg, reason) => classifyError(Object.assign(new Error(msg), { statusCode: status, provider: 'google', reason }));
    assert.equal(g(404, 'Google Docs gdocs_read_doc failed: Requested entity was not found.', 'NOT_FOUND').errorType, 'GOOGLE_DOC_NOT_FOUND');
    assert.equal(g(403, 'Google Docs gdocs_read_doc failed: The caller does not have permission', 'forbidden').errorType, 'GOOGLE_PERMISSION_DENIED');
    const quota = g(429, 'Google Docs gdocs_create_doc failed: Quota exceeded for quota metric', 'rateLimitExceeded');
    assert.equal(quota.errorType, 'GOOGLE_QUOTA_EXCEEDED');
    assert.equal(quota.retryable, true);

    // A Gemini quota error must still get the Gemini hint
    const gemini = classifyError(Object.assign(new Error('Resource has been exhausted (e.g. check quota).'), { statusCode: 429 }));
    assert.equal(gemini.errorType, 'QUOTA_EXHAUSTED');
  });
});

describe('Validator updates', () => {
  const run = (fn, body) => {
    const req = { body };
    let err;
    fn(req, {}, (e) => { err = e; });
    return { req, err };
  };

  it('accepts natural-language agentPrompt and strips control chars; rejects oversize or non-string', () => {
    const ok = run(validateResearchInput, { topic: 'Stokes 135*', agentPrompt: "Read my 'Ashes' doc — then save to Google Docs!\u0007" });
    assert.equal(ok.err, undefined);
    assert.equal(ok.req.sanitized.agentPrompt, "Read my 'Ashes' doc — then save to Google Docs!");
    assert.equal(run(validateScriptInput, { topic: 'Kohli', agentPrompt: 'x'.repeat(2001) }).err.statusCode, 400);
    assert.equal(run(validateScriptInput, { topic: 'Kohli', agentPrompt: { a: 1 } }).err.statusCode, 400);
    assert.equal(run(validateScriptInput, { topic: 'Kohli' }).req.sanitized.agentPrompt, '');
  });

  it('validates confirm-action bodies and blocks prototype pollution', () => {
    assert.equal(run(validateConfirmActionInput, { confirmationToken: 'a'.repeat(32), approved: true }).err, undefined);
    assert.equal(run(validateConfirmActionInput, { confirmationToken: 'a b'.repeat(12), approved: true }).err.statusCode, 400);
    assert.equal(run(validateConfirmActionInput, JSON.parse('{"confirmationToken":"aaaaaaaaaaaaaaaaaaaaaaaa","approved":true,"__proto__":{"x":1}}')).err.statusCode, 400);
  });
});
