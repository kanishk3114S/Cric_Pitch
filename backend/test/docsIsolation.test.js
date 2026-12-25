import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

process.env.NODE_ENV = 'test';
for (const method of ['log', 'info', 'debug']) {
  console[method] = (...args) => process.stderr.write(`${args.map(String).join(' ')}\n`);
}

const { InMemoryTransport } = await import('@modelcontextprotocol/sdk/inMemory.js');
const { app } = await import('../server.js');
const { createGoogleDocsHandlers, normalizeGoogleError } = await import('../mcp/googleDocsTools.js');
const { buildGoogleDocsMcpServer } = await import('../mcp/googleDocsMcpServer.js');
const { mcpToolsToFunctionDeclarations } = await import('../mcp/schemaConverter.js');
const { __setMcpTransportFactoryForTests, callDocsTool, getDocsFunctionDeclarations, listDocsTools } = await import('../mcp/mcpClient.js');
const { buildDocsAgentTools } = await import('../agents/docsAgentTools.js');
const { createPendingConfirmation, resolveConfirmation } = await import('../agents/docsActionGate.js');
const { __clearConfirmationStore, confirmationStoreSize, peekPendingActions, savePendingActions } = await import('../agents/confirmationStore.js');
const { runAgenticResearch } = await import('../researchAgent/agent.js');
const { makeDoc, createMockGoogle } = await import('./helpers/mockGoogle.js');
const { authHeaders } = await import('./helpers/authSession.js');

const DOC_ID = 'sharedDoc_ABCDEFGHIJ';
const USERS = {
  a: { sub: 'google-user-a', token: 'secret-token-user-a' },
  b: { sub: 'google-user-b', token: 'secret-token-user-b' },
};
const authOf = (u) => ({ accessToken: u.token });
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

/** Each token gets its own fake Google account, with latency to expose races. */
let google;
function freshGoogle() {
  google = {};
  for (const [key, user] of Object.entries(USERS)) {
    google[user.token] = createMockGoogle({
      documents: { [DOC_ID]: makeDoc(DOC_ID, `Private notes of ${key}`, [{ text: `only ${key} may read this` }]) },
      listFiles: [{ id: DOC_ID, name: `Private notes of ${key}` }],
    });
    const { get } = google[user.token].docs.documents;
    google[user.token].docs.documents.get = async (args) => { await delay(key === 'a' ? 15 : 3); return get(args); };
  }
}

before(async () => {
  process.env.GOOGLE_CLIENT_ID ||= 'test-client-id';
  process.env.GOOGLE_CLIENT_SECRET ||= 'test-client-secret';
  await __setMcpTransportFactoryForTests(() => {
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    buildGoogleDocsMcpServer((auth) => {
      const account = google[auth?.accessToken];
      return account ? createGoogleDocsHandlers({ docs: account.docs, drive: account.drive }) : null;
    }).connect(serverSide);
    return clientSide;
  });
});
after(() => __setMcpTransportFactoryForTests(null));
beforeEach(() => { freshGoogle(); __clearConfirmationStore(); });

describe('Per-user MCP credentials over one shared connection', () => {
  it('serves each sequential call with the caller\'s own Google account', async () => {
    for (const key of ['a', 'b', 'a']) {
      const doc = await callDocsTool('gdocs_read_doc', { documentId: DOC_ID }, { auth: authOf(USERS[key]) });
      assert.equal(doc.title, `Private notes of ${key}`);
    }
  });

  it('never mixes accounts under interleaved concurrent calls', async () => {
    const keys = Array.from({ length: 40 }, (_, i) => (i % 2 ? 'a' : 'b'));
    const docs = await Promise.all(keys.map((k) => callDocsTool('gdocs_read_doc', { documentId: DOC_ID }, { auth: authOf(USERS[k]) })));
    docs.forEach((doc, i) => {
      assert.equal(doc.title, `Private notes of ${keys[i]}`);
      assert.match(doc.text, new RegExp(`only ${keys[i]} may read`));
    });
    assert.equal(google[USERS.a.token].calls.docsGet.length, 20);
    assert.equal(google[USERS.b.token].calls.docsGet.length, 20);
  });

  it('refuses a call with no credentials, even right after another user\'s call', async () => {
    await callDocsTool('gdocs_list_docs', {}, { auth: authOf(USERS.a) });
    for (const opts of [undefined, {}, { auth: null }, { auth: { accessToken: '' } }]) {
      await assert.rejects(() => callDocsTool('gdocs_list_docs', {}, opts), (e) => e.code === 'GOOGLE_DOCS_AUTH_REQUIRED' && e.statusCode === 403);
    }
    await assert.rejects(() => callDocsTool('gdocs_list_docs', {}, { auth: { accessToken: 'unknown' } }), (e) => e.statusCode === 403);
  });

  it('ignores credentials the model tries to pass as tool arguments', async () => {
    const res = await callDocsTool('gdocs_list_docs', { accessToken: USERS.b.token, _meta: { 'cricpitch/google-auth': authOf(USERS.b) } }, { auth: authOf(USERS.a) });
    assert.equal(res.documents[0].title, 'Private notes of a');
    assert.equal(google[USERS.b.token].calls.filesList.length, 0);
  });

  it('keeps auth fields out of the MCP schemas and Gemini declarations', async () => {
    const { tools } = await buildDocsAgentTools({ outputLabel: 'script', docsAuth: authOf(USERS.a) });
    const visible = JSON.stringify([await listDocsTools(), await getDocsFunctionDeclarations(), Object.values(tools).map((t) => t.declaration)]);
    assert.ok(!/token|credential|google-auth|ownerSub|secret/i.test(visible));

    const [decl] = mcpToolsToFunctionDeclarations([{ name: 'x', inputSchema: { type: 'object', properties: { title: { type: 'string' }, accessToken: { type: 'string' }, _meta: { type: 'object' } }, required: ['title', 'accessToken'] } }]);
    assert.deepEqual(Object.keys(decl.parameters.properties), ['title']);
    assert.deepEqual(decl.parameters.required, ['title']);
  });

  it('offers no Docs tools until the user has granted access', async () => {
    const res = await buildDocsAgentTools({ outputLabel: 'script', docsAuth: null });
    assert.deepEqual([res.available, res.tools], [false, {}]);
    assert.match(res.notice, /Grant Docs Access/);
  });

  it('never shows a token to the model or the client during a full agent run', async () => {
    const seen = [];
    const turns = [
      { functionCalls: [{ name: 'gdocs_read_doc', args: { documentId: DOC_ID } }] },
      { functionCalls: [{ name: 'gdocs_create_doc', args: { insertGeneratedOutput: true } }] },
      { text: '{"needsDossier":true,"summary":"Queued."}' },
    ];
    const caller = {
      async generate(request) {
        seen.push(JSON.stringify(request));
        const turn = turns.shift();
        const parts = turn.text ? [{ text: turn.text }] : turn.functionCalls.map((functionCall) => ({ functionCall }));
        return { response: { candidates: [{ content: { role: 'model', parts } }] }, model: 'gemini-test' };
      },
    };
    const result = await runAgenticResearch(
      { topic: 'Stokes 135*', preContext: ['Save the final dossier to a new Google Doc'], user: { sub: USERS.a.sub }, docsAuth: authOf(USERS.a) },
      {
        caller,
        registry: { webSearch: async () => ({ results: [{ title: 'T', url: 'https://x.test', snippet: 's' }], images: [] }) },
        synthesize: async (sys, user) => { seen.push(sys + user); return { synthesizedReport: { executiveSummary: 'ok' } }; },
      }
    );
    assert.ok(seen.length >= 2);
    assert.ok(!seen.join().includes(USERS.a.token), 'prompts and tool results carry no token');
    assert.ok(!JSON.stringify(result).includes(USERS.a.token));
    assert.ok(!JSON.stringify(peekPendingActions(result.pendingConfirmation.confirmationToken)).includes(USERS.a.token), 'the pending store holds no token');
    assert.equal(google[USERS.a.token].calls.docsGet.length, 1);
    assert.equal(google[USERS.b.token].calls.docsGet.length, 0);
  });

  it('redacts anything token-shaped from Google error messages', () => {
    const { message } = normalizeGoogleError(new Error('bad ya29.a0AbC-d_e and Bearer abc.def and 1//0gRefresh-Tok'));
    assert.ok(!/a0AbC|abc\.def|0gRefresh/.test(message));
  });

  it('treats a default folder the user cannot open as absent, but still reports other failures', async () => {
    const notFound = () => Object.assign(new Error('File not found: .'), { response: { status: 404, data: { error: { code: 404, message: 'File not found: .' } } } });
    const mock = createMockGoogle({ listFiles: [{ id: DOC_ID, name: 'Mine' }] });
    const { list } = mock.drive.files;
    mock.drive.files.list = async (p) => { if (p.q.includes(' in parents')) throw notFound(); return list(p); };
    mock.drive.files.update = async () => { throw notFound(); };
    const handlers = createGoogleDocsHandlers({ ...mock, defaultFolderId: 'ownersFolder_12345' });
    assert.equal((await handlers.gdocs_list_docs({})).count, 1);
    await assert.rejects(() => handlers.gdocs_list_docs({ scope: 'folder' }));
    assert.equal((await handlers.gdocs_create_doc({ title: 'T', content: 'x' })).warning, undefined);
    assert.match((await handlers.gdocs_create_doc({ title: 'T', content: 'x', folderId: 'explicitFolder_123' })).warning, /could not be moved/);
  });
});

describe('Pending Google Docs changes belong to one account', () => {
  const queueFor = (u) => createPendingConfirmation({
    queued: [{ name: 'gdocs_create_doc', args: { title: 'Mine', content: 'x'.repeat(700) } }, { name: 'gdocs_delete_doc', args: { documentId: DOC_ID } }],
    generatedMarkdown: null, outputLabel: 'script', defaultTitle: 'x', state: { agent: 'script' }, ownerSub: u.sub, docsAuth: authOf(u),
  });

  it('403s another account for approve and skip, without consuming the token', async () => {
    const { pendingConfirmation } = await queueFor(USERS.a);
    const token = pendingConfirmation.confirmationToken;
    let calls = 0;
    const callTool = async () => { calls++; return {}; };
    for (const user of [{ sub: USERS.b.sub }, undefined, {}]) {
      for (const approved of [true, false]) {
        await assert.rejects(() => resolveConfirmation({ token, approved, user, callTool }), (e) => e.code === 'CONFIRMATION_FORBIDDEN' && e.statusCode === 403);
      }
    }
    assert.equal(calls, 0);
    assert.ok(peekPendingActions(token), 'still there for its owner');
  });

  it('keeps ownership when a multi-step queue is re-issued', async () => {
    const { pendingConfirmation } = await queueFor(USERS.a);
    const first = await resolveConfirmation({ token: pendingConfirmation.confirmationToken, approved: false, user: { sub: USERS.a.sub } });
    const next = first.nextConfirmation.confirmationToken;
    await assert.rejects(() => resolveConfirmation({ token: next, approved: true, user: { sub: USERS.b.sub } }), (e) => e.code === 'CONFIRMATION_FORBIDDEN');
    assert.equal(peekPendingActions(next).ownerSub, USERS.a.sub);
  });

  it('requires an owner and stops one account evicting everyone else\'s changes', () => {
    const actions = [{ toolName: 'gdocs_delete_doc', args: {} }];
    assert.throws(() => savePendingActions({ actions, state: {} }), /ownerSub/);
    const { token } = savePendingActions({ actions, state: {}, ownerSub: USERS.b.sub });
    for (let i = 0; i < 300; i++) savePendingActions({ actions, state: {}, ownerSub: USERS.a.sub });
    assert.ok(peekPendingActions(token));
    assert.equal(confirmationStoreSize(), 21);
  });

  describe('over HTTP', () => {
    let server;
    let url;
    before(() => new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => { url = `http://127.0.0.1:${server.address().port}/api/v1/agent/confirm-action`; resolve(); });
    }));
    after(() => new Promise((resolve) => server.close(resolve)));

    const decide = async (u, confirmationToken, approved, session = {}) => {
      const res = await fetch(url, { method: 'POST', headers: authHeaders({ sub: u.sub, accessToken: u.token, ...session }), body: JSON.stringify({ confirmationToken, approved }) });
      return { status: res.status, body: await res.json() };
    };

    it('blocks user B, then runs the change in user A\'s Google account only', async () => {
      const { pendingConfirmation: { confirmationToken } } = await queueFor(USERS.a);
      const stolen = await decide(USERS.b, confirmationToken, true);
      assert.deepEqual([stolen.status, stolen.body.errorType], [403, 'CONFIRMATION_FORBIDDEN']);

      const ok = await decide(USERS.a, confirmationToken, true);
      assert.equal(ok.status, 200);
      assert.equal(ok.body.data.executed, true);
      assert.equal(google[USERS.a.token].calls.docsCreate.length, 1);
      assert.equal(google[USERS.b.token].calls.docsCreate.length, 0);
    });

    it('needs Docs access to approve, but not to skip, and keeps the change until then', async () => {
      const { pendingConfirmation: { confirmationToken } } = await queueFor(USERS.a);
      const noDocs = { hasDocsScope: false, accessToken: null, refreshToken: null };
      const approve = await decide(USERS.a, confirmationToken, true, noDocs);
      assert.deepEqual([approve.status, approve.body.errorType], [403, 'GOOGLE_DOCS_AUTH_REQUIRED']);
      const skip = await decide(USERS.a, confirmationToken, false, noDocs);
      assert.equal(skip.status, 200);
      assert.equal(skip.body.data.executed, false);
    });
  });
});
