import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createGoogleDocsHandlers, runDocsTool, normalizeGoogleError, MUTATING_DOC_TOOLS, READ_ONLY_DOC_TOOLS } from '../mcp/googleDocsTools.js';
import { buildGoogleDocsMcpServer } from '../mcp/googleDocsMcpServer.js';
import { jsonSchemaToGeminiSchema, mcpToolsToFunctionDeclarations } from '../mcp/schemaConverter.js';
import { extractParagraphs, findSection, buildFormattedInsert, textInRange, getBodyEndIndex } from '../mcp/docStructure.js';
import {
  __setMcpTransportFactoryForTests,
  listDocsTools,
  getDocsFunctionDeclarations,
  callDocsTool,
  closeMcpClient,
  parseToolResult,
} from '../mcp/mcpClient.js';
import { makeDoc, createMockGoogle } from './helpers/mockGoogle.js';

const DOC_ID = 'scriptDoc_ABCDEFGHIJ';
const scriptDoc = () => makeDoc(DOC_ID, 'Stokes Script', [
  { text: 'Stokes Script', style: 'TITLE' },
  { text: 'PART 1: INTRO (THE HOOK & STAKES)', style: 'HEADING_2' },
  { text: 'Saal tha 2019...' },
  { text: 'PART 2: MAIN (THE BATTLE & TURNAROUND)', style: 'HEADING_2' },
  { text: 'Leach ne chashma saaf kiya.' },
  { text: 'PART 3: OUTRO (THE CLIMAX & LEGACY)', style: 'HEADING_2' },
  { text: 'Aur Headingley amar ho gaya.' },
]);

const parse = (result) => JSON.parse(result.content[0].text);

describe('MCP Schema Conversion (MCP JSON Schema → Gemini functionDeclarations)', () => {
  it('upper-cases types, keeps required/enum/description and drops unsupported keywords', () => {
    const out = jsonSchemaToGeminiSchema({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      additionalProperties: false,
      properties: {
        query: { type: 'string', maxLength: 200, description: 'q', pattern: '^x' },
        limit: { type: 'integer', minimum: 1, maximum: 9007199254740991 },
        scope: { type: 'string', enum: ['auto', 'all'] },
        tags: { type: 'array', items: { type: 'string' }, maxItems: 5 },
        maybe: { type: ['string', 'null'] },
        either: { anyOf: [{ type: 'number' }, { type: 'null' }] },
      },
      required: ['query', 'ghost'],
    });
    assert.equal(out.type, 'OBJECT');
    assert.equal(out.additionalProperties, undefined);
    assert.equal(out.$schema, undefined);
    assert.deepEqual(out.required, ['query']);
    assert.deepEqual(out.properties.query, { type: 'STRING', description: 'q', maxLength: '200' });
    assert.equal(out.properties.limit.type, 'INTEGER');
    assert.equal(out.properties.limit.minimum, 1);
    assert.equal(out.properties.limit.maximum, undefined, 'absurd bounds are dropped');
    assert.deepEqual(out.properties.scope.enum, ['auto', 'all']);
    assert.equal(out.properties.tags.items.type, 'STRING');
    assert.equal(out.properties.tags.maxItems, '5');
    assert.equal(out.properties.maybe.nullable, true);
    assert.equal(out.properties.either.type, 'NUMBER');
    assert.equal(out.properties.either.nullable, true);
  });

  it('maps an MCP tool list into named declarations with OBJECT parameters', () => {
    const decls = mcpToolsToFunctionDeclarations([
      { name: 'a', description: 'A', inputSchema: { type: 'object', properties: { x: { type: 'boolean' } } } },
      { name: 'b' },
    ]);
    assert.equal(decls.length, 2);
    assert.equal(decls[0].parameters.properties.x.type, 'BOOLEAN');
    assert.deepEqual(decls[1].parameters, { type: 'OBJECT', properties: {} });
  });
});

describe('Google Docs MCP server over MCP protocol (in-memory transport, mocked googleapis)', () => {
  const mock = createMockGoogle({ documents: { [DOC_ID]: scriptDoc() }, listFiles: [{ id: DOC_ID, name: 'Stokes Script' }] });

  after(async () => {
    await __setMcpTransportFactoryForTests(null);
  });

  it('registers all 7 gdocs_* tools and passes listTools() inspection', async () => {
    const handlers = createGoogleDocsHandlers({ docs: mock.docs, drive: mock.drive });
    await __setMcpTransportFactoryForTests(() => {
      const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
      buildGoogleDocsMcpServer(handlers).connect(serverSide);
      return clientSide;
    });

    const tools = await listDocsTools();
    const names = tools.map((t) => t.name).sort();
    assert.deepEqual(names, [...READ_ONLY_DOC_TOOLS, ...MUTATING_DOC_TOOLS].sort());
    const del = tools.find((t) => t.name === 'gdocs_delete_doc');
    assert.equal(del.annotations.destructiveHint, true);
    assert.equal(tools.find((t) => t.name === 'gdocs_read_doc').annotations.readOnlyHint, true);

    const decls = await getDocsFunctionDeclarations();
    const create = decls.find((d) => d.name === 'gdocs_create_doc');
    assert.equal(create.parameters.type, 'OBJECT');
    assert.ok(create.parameters.required.includes('title'));
    assert.equal(create.parameters.properties.content.type, 'STRING');
  });

  it('executes a read tool end-to-end and returns parsed JSON', async () => {
    const res = await callDocsTool('gdocs_list_docs', { query: 'Stokes' }, { auth: { accessToken: 'token-a' } });
    assert.equal(res.count, 1);
    assert.equal(res.documents[0].documentId, DOC_ID);
    assert.match(res.documents[0].url, /docs\.google\.com\/document\/d\//);
  });

  it('surfaces validation failures as classified DocsToolError (400)', async () => {
    await assert.rejects(() => callDocsTool('gdocs_read_doc', { documentId: 'bad id!' }, { auth: { accessToken: 'token-a' } }), (err) => {
      assert.equal(err.name, 'DocsToolError');
      assert.equal(err.statusCode, 400);
      assert.equal(err.provider, 'google');
      return true;
    });
    await closeMcpClient();
  });
});

describe('gdocs_* handler validation & behaviour (mocked googleapis)', () => {
  it('rejects invalid arguments before any Google API call', async () => {
    const mock = createMockGoogle();
    const handlers = createGoogleDocsHandlers({ docs: mock.docs, drive: mock.drive });
    const bad = [
      ['gdocs_read_doc', { documentId: '../etc/passwd' }],
      ['gdocs_create_doc', { title: '', content: 'x' }],
      ['gdocs_replace_text', { documentId: DOC_ID, replaceText: 'x' }],
      ['gdocs_replace_text', { documentId: DOC_ID, findText: 'a', sectionHeading: 'b', replaceText: 'x' }],
      ['gdocs_delete_range', { documentId: DOC_ID, startIndex: 5 }],
      ['gdocs_delete_range', { documentId: DOC_ID, sectionHeading: 'X', startIndex: 1, endIndex: 3 }],
      ['gdocs_list_docs', { limit: 500 }],
    ];
    for (const [name, args] of bad) {
      const res = await runDocsTool(handlers, name, args);
      assert.equal(res.isError, true, `${name} should reject ${JSON.stringify(args)}`);
      assert.equal(parse(res).error.status, 400);
    }
    assert.equal(mock.calls.docsGet.length + mock.calls.docsCreate.length + mock.calls.filesList.length, 0);
  });

  it('gdocs_list_docs searches non-trashed docs, escapes quotes, and falls back from folder to all of Drive', async () => {
    const mock = createMockGoogle({ listFiles: [{ id: DOC_ID, name: "Kohli's Research" }], folderFiles: [] });
    const handlers = createGoogleDocsHandlers({ docs: mock.docs, drive: mock.drive, defaultFolderId: 'folder_ABCDEFGHIJ' });
    const res = parse(await runDocsTool(handlers, 'gdocs_list_docs', { query: "Kohli's" }));
    assert.equal(mock.calls.filesList.length, 2);
    assert.match(mock.calls.filesList[0].q, /'folder_ABCDEFGHIJ' in parents/);
    assert.match(mock.calls.filesList[0].q, /trashed=false/);
    assert.match(mock.calls.filesList[0].q, /name contains 'Kohli\\'s'/);
    assert.doesNotMatch(mock.calls.filesList[1].q, /in parents/);
    assert.equal(res.scope, 'all');
    assert.equal(res.count, 1);
  });

  it('gdocs_read_doc returns title, clean text and exact paragraph index metadata', async () => {
    const mock = createMockGoogle({ documents: { [DOC_ID]: scriptDoc() } });
    const handlers = createGoogleDocsHandlers({ docs: mock.docs, drive: mock.drive });
    const res = parse(await runDocsTool(handlers, 'gdocs_read_doc', { documentId: DOC_ID }));
    assert.equal(res.title, 'Stokes Script');
    assert.ok(res.text.includes('Leach ne chashma saaf kiya.'));
    assert.equal(res.paragraphs[0].startIndex, 1);
    const outro = res.paragraphs.find((p) => p.text.startsWith('PART 3'));
    assert.equal(outro.style, 'HEADING_2');
    assert.equal(res.bodyEndIndex, res.paragraphs.at(-1).endIndex);
  });

  it('gdocs_create_doc creates, formats with headings/bullets, and moves into the folder', async () => {
    const mock = createMockGoogle();
    const handlers = createGoogleDocsHandlers({ docs: mock.docs, drive: mock.drive, defaultFolderId: 'folder_ABCDEFGHIJ' });
    const res = parse(await runDocsTool(handlers, 'gdocs_create_doc', { title: 'Kohli 82*', content: '# Kohli 82*\n- **MCG** night\nBody' }));
    assert.equal(res.documentId, 'newDoc_1234567890');
    assert.equal(res.url, 'https://docs.google.com/document/d/newDoc_1234567890/edit');
    assert.equal(res.placedInFolder, 'folder_ABCDEFGHIJ');

    const reqs = mock.calls.batchUpdate[0].requests;
    assert.deepEqual(reqs[0], { insertText: { location: { index: 1 }, text: 'Kohli 82*\nMCG night\nBody' } });
    assert.ok(reqs.some((r) => r.updateParagraphStyle?.paragraphStyle.namedStyleType === 'HEADING_1' && r.updateParagraphStyle.range.startIndex === 1));
    assert.ok(reqs.some((r) => r.createParagraphBullets?.range.startIndex === 11));
    assert.ok(reqs.some((r) => r.updateTextStyle?.textStyle.bold && r.updateTextStyle.range.startIndex === 11 && r.updateTextStyle.range.endIndex === 14));
    assert.equal(mock.calls.filesUpdate[0].addParents, 'folder_ABCDEFGHIJ');
    assert.equal(mock.calls.filesUpdate[0].removeParents, 'rootFolder');
  });

  it('gdocs_append_text inserts at the document end on a new paragraph', async () => {
    const mock = createMockGoogle({ documents: { [DOC_ID]: scriptDoc() } });
    const handlers = createGoogleDocsHandlers({ docs: mock.docs, drive: mock.drive });
    await runDocsTool(handlers, 'gdocs_append_text', { documentId: DOC_ID, text: 'New outro line' });
    const bodyEnd = getBodyEndIndex(scriptDoc());
    const insert = mock.calls.batchUpdate[0].requests[0].insertText;
    assert.equal(insert.location.index, bodyEnd - 1);
    assert.equal(insert.text, '\nNew outro line');
  });

  it('gdocs_replace_text supports replaceAllText and section-body rewrites', async () => {
    const mock = createMockGoogle({ documents: { [DOC_ID]: scriptDoc() } });
    const handlers = createGoogleDocsHandlers({ docs: mock.docs, drive: mock.drive });

    const r1 = parse(await runDocsTool(handlers, 'gdocs_replace_text', { documentId: DOC_ID, findText: 'Leach', replaceText: 'Jack Leach' }));
    assert.equal(r1.occurrencesChanged, 2);
    assert.deepEqual(mock.calls.batchUpdate[0].requests[0].replaceAllText.containsText, { text: 'Leach', matchCase: true });

    await runDocsTool(handlers, 'gdocs_replace_text', { documentId: DOC_ID, sectionHeading: 'PART 2: MAIN', replaceText: 'Naya main part' });
    const paragraphs = extractParagraphs(scriptDoc());
    const section = findSection(paragraphs, 'PART 2: MAIN', getBodyEndIndex(scriptDoc()));
    const reqs = mock.calls.batchUpdate[1].requests;
    assert.deepEqual(reqs[0].deleteContentRange.range, { startIndex: section.bodyStart, endIndex: section.sectionEnd });
    assert.equal(reqs[1].insertText.location.index, section.bodyStart);
    assert.equal(reqs[1].insertText.text, 'Naya main part\n');
  });

  it('gdocs_delete_range deletes a section by heading and refuses when the doc changed since preview', async () => {
    const mock = createMockGoogle({ documents: { [DOC_ID]: scriptDoc() } });
    const handlers = createGoogleDocsHandlers({ docs: mock.docs, drive: mock.drive });

    const ok = parse(await runDocsTool(handlers, 'gdocs_delete_range', { documentId: DOC_ID, sectionHeading: 'outro' }));
    assert.ok(ok.deletedCharacters > 0);
    const range = mock.calls.batchUpdate[0].requests[0].deleteContentRange.range;
    const bodyEnd = getBodyEndIndex(scriptDoc());
    assert.equal(range.endIndex, bodyEnd - 1, 'never deletes the final body newline');

    const stale = await runDocsTool(handlers, 'gdocs_delete_range', { documentId: DOC_ID, startIndex: 1, endIndex: 5, expectedText: 'nope' });
    assert.equal(stale.isError, true);
    assert.match(parse(stale).error.message, /changed since this deletion was previewed/);
    assert.equal(mock.calls.batchUpdate.length, 1, 'stale deletion must not reach batchUpdate');
  });

  it('gdocs_delete_doc moves the doc to Trash and never hard-deletes', async () => {
    const mock = createMockGoogle({ documents: { [DOC_ID]: scriptDoc() } });
    const handlers = createGoogleDocsHandlers({ docs: mock.docs, drive: mock.drive });
    const res = parse(await runDocsTool(handlers, 'gdocs_delete_doc', { documentId: DOC_ID }));
    assert.equal(res.trashed, true);
    assert.deepEqual(mock.calls.filesUpdate[0].requestBody, { trashed: true });
    assert.equal(mock.calls.filesDelete.length, 0);
  });

  it('normalizes OAuth invalid_grant and API 404 errors without leaking secrets', async () => {
    const oauth = new Error('invalid_grant');
    oauth.response = { status: 400, data: { error: 'invalid_grant', error_description: 'Token has been expired or revoked.' } };
    const n1 = normalizeGoogleError(oauth);
    assert.equal(n1.reason, 'invalid_grant');
    assert.match(n1.message, /invalid_grant/);

    const mock = createMockGoogle();
    const handlers = createGoogleDocsHandlers({ docs: mock.docs, drive: mock.drive });
    const res = await runDocsTool(handlers, 'gdocs_read_doc', { documentId: 'missingDoc_12345' });
    assert.equal(res.isError, true);
    assert.equal(parse(res).error.status, 404);
    assert.throws(() => parseToolResult('gdocs_read_doc', res), (e) => e.statusCode === 404 && e.reason === 'NOT_FOUND');
  });
});

describe('Document structure helpers', () => {
  it('resolves exact text for index ranges', () => {
    const paragraphs = extractParagraphs(scriptDoc());
    assert.equal(textInRange(paragraphs, 1, 7), 'Stokes');
  });

  it('builds trailing-newline inserts without restyling the preceding paragraph', () => {
    const { text, requests } = buildFormattedInsert('## Heading\nBody', 20, { prefix: '\n' });
    assert.equal(text, '\nHeading\nBody');
    const reset = requests.find((r) => r.updateParagraphStyle?.paragraphStyle.namedStyleType === 'NORMAL_TEXT');
    assert.equal(reset.updateParagraphStyle.range.startIndex, 21, 'style reset starts after the prefix newline');
  });
});
