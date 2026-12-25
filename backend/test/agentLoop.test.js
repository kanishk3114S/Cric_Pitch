import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';

const { runAgentLoop, extractJsonObject, MAX_AGENT_STEPS } = await import('../agents/agentLoop.js');
const { createAgentModelCaller } = await import('../agents/geminiAgentClient.js');
const { runAgenticScript } = await import('../scriptAgent/script.agent.js');
const { runAgenticResearch } = await import('../researchAgent/agent.js');
const { __clearConfirmationStore, peekPendingActions } = await import('../agents/confirmationStore.js');
const { augmentDocsDeclarationsForAgent, withGeneratedSaveFallback } = await import('../agents/docsActionGate.js');
const { detectDocsIntent, stripDocsInstructions, partitionDocsLines, requestsGeneratedOutputSave, requestsNewDocForGeneratedOutput } = await import('../agents/docsIntent.js');

// ── Test doubles ───────────────────────────────────────────────────────────

const call = (name, args = {}) => ({ functionCall: { name, args } });
const modelTurn = (...parts) => ({ candidates: [{ content: { role: 'model', parts } }] });
const textTurn = (text) => modelTurn({ text });

/** Scripted Gemini caller: returns the queued responses in order and records requests. */
function scriptedCaller(responses) {
  const requests = [];
  return {
    requests,
    async generate(req) {
      requests.push(structuredClone(req));
      const next = responses.shift();
      if (!next) throw new Error('scriptedCaller ran out of responses');
      return { response: typeof next === 'function' ? next(req) : next, model: 'gemini-test' };
    },
  };
}

/** Fake Docs tool provider: real tool shapes, no MCP process. */
function fakeDocsProvider({ readResult, onRead } = {}) {
  const executed = [];
  const provider = async ({ outputLabel }) => {
    const decl = (name, required = []) => ({ name, description: name, parameters: { type: 'OBJECT', properties: { documentId: { type: 'STRING' }, title: { type: 'STRING' }, content: { type: 'STRING' } }, required } });
    const declarations = augmentDocsDeclarationsForAgent(
      [decl('gdocs_list_docs'), decl('gdocs_read_doc', ['documentId']), decl('gdocs_create_doc', ['title', 'content']), decl('gdocs_delete_doc', ['documentId'])],
      outputLabel
    );
    const byName = Object.fromEntries(declarations.map((d) => [d.name, d]));
    const mutatingSpy = (name) => async () => {
      executed.push(name);
      throw new Error(`${name} must never execute inside the loop`);
    };
    return {
      available: true,
      notice: null,
      tools: {
        gdocs_list_docs: { declaration: byName.gdocs_list_docs, kind: 'mcp-read', execute: async (a) => { executed.push('gdocs_list_docs'); return { count: 1, documents: [{ documentId: 'kohliDoc_123456', title: 'Kohli Research' }], query: a.query }; } },
        gdocs_read_doc: { declaration: byName.gdocs_read_doc, kind: 'mcp-read', execute: async (a) => { executed.push('gdocs_read_doc'); onRead?.(a); return readResult; } },
        gdocs_create_doc: { declaration: byName.gdocs_create_doc, kind: 'mcp-write', mutating: true, execute: mutatingSpy('gdocs_create_doc') },
        gdocs_delete_doc: { declaration: byName.gdocs_delete_doc, kind: 'mcp-write', mutating: true, execute: mutatingSpy('gdocs_delete_doc') },
      },
    };
  };
  return { provider, executed };
}

const sampleScript = (topic) => ({
  title: topic,
  wordCount: 9,
  estimatedDurationMinutes: '1 min',
  sections: { intro: 'Saal tha 2022.', main: 'Kohli ne Rauf ko six mara.', outro: 'Legend.' },
  matchedStyleChunks: [],
});

beforeEach(() => __clearConfirmationStore());

// ── Core loop ──────────────────────────────────────────────────────────────

describe('Agentic loop (bounded Gemini function calling)', () => {
  it('executes read-only tools, feeds functionResponses back, and returns the final JSON', async () => {
    const caller = scriptedCaller([
      modelTurn(call('lookup', { q: 'Stokes' })),
      textTurn('```json\n{"answer": 42}\n```'),
    ]);
    let executed = 0;
    const out = await runAgentLoop({
      agentName: 'T',
      systemInstruction: 'sys',
      userPrompt: 'go',
      caller,
      tools: {
        lookup: {
          declaration: { name: 'lookup', description: 'x', parameters: { type: 'OBJECT', properties: {} } },
          kind: 'local',
          execute: async (a) => { executed++; return { found: a.q }; },
        },
      },
    });

    assert.equal(executed, 1);
    assert.deepEqual(out.finalJson, { answer: 42 });
    assert.equal(out.stopReason, 'completed');
    assert.equal(caller.requests[0].config.tools[0].functionDeclarations[0].name, 'lookup');
    const fnResponse = caller.requests[1].contents.at(-1).parts[0].functionResponse;
    assert.deepEqual(fnResponse, { name: 'lookup', response: { output: { found: 'Stokes' } } });
  });

  it('NEVER executes mutating Docs tools: they are queued and reported as pending approval', async () => {
    let mutated = false;
    const caller = scriptedCaller([
      modelTurn(call('gdocs_delete_doc', { documentId: 'abcdefghij12' }), call('gdocs_delete_doc', { documentId: 'abcdefghij12' })),
      textTurn('{"done": true}'),
    ]);
    const out = await runAgentLoop({
      agentName: 'T',
      systemInstruction: 's',
      userPrompt: 'delete it',
      caller,
      tools: {
        gdocs_delete_doc: {
          declaration: { name: 'gdocs_delete_doc', description: 'd', parameters: { type: 'OBJECT', properties: {} } },
          kind: 'mcp-write',
          mutating: true,
          execute: async () => { mutated = true; },
        },
      },
    });

    assert.equal(mutated, false);
    assert.equal(out.queuedMutations.length, 1, 'duplicate proposals are de-duplicated');
    const responses = caller.requests[1].contents.at(-1).parts.map((p) => p.functionResponse.response.status);
    assert.deepEqual(responses, ['PENDING_USER_APPROVAL', 'ALREADY_QUEUED']);
    assert.deepEqual(out.trace.map((t) => t.status), ['queued', 'queued']);
  });

  it('captures tool errors as functionResponse errors instead of crashing', async () => {
    const caller = scriptedCaller([modelTurn(call('boom'), call('missing')), textTurn('{}')]);
    const out = await runAgentLoop({
      agentName: 'T', systemInstruction: 's', userPrompt: 'p', caller,
      tools: { boom: { declaration: { name: 'boom', parameters: { type: 'OBJECT', properties: {} } }, kind: 'local', execute: async () => { throw new Error('kaput'); } } },
    });
    const parts = caller.requests[1].contents.at(-1).parts;
    assert.match(parts[0].functionResponse.response.error, /kaput/);
    assert.match(parts[1].functionResponse.response.error, /Unknown tool/);
    assert.deepEqual(out.trace.map((t) => t.status), ['error', 'error']);
  });

  it(`stops after MAX_AGENT_STEPS (${MAX_AGENT_STEPS}) and forces a tool-less final answer`, async () => {
    const responses = Array.from({ length: MAX_AGENT_STEPS }, (_, i) => modelTurn(call('ping', { i })));
    responses.push(textTurn('{"forced": true}'));
    const caller = scriptedCaller(responses);
    const out = await runAgentLoop({
      agentName: 'T', systemInstruction: 's', userPrompt: 'p', caller, maxToolCalls: 100,
      tools: { ping: { declaration: { name: 'ping', parameters: { type: 'OBJECT', properties: {} } }, kind: 'local', execute: async () => 'pong' } },
    });
    assert.equal(out.stopReason, 'max_steps');
    assert.equal(caller.requests.length, MAX_AGENT_STEPS + 1);
    assert.equal(caller.requests.at(-1).config.toolConfig.functionCallingConfig.mode, 'NONE');
    assert.deepEqual(out.finalJson, { forced: true });
  });

  it('extracts JSON leniently and returns null for non-JSON text', () => {
    assert.deepEqual(extractJsonObject('Sure! {"a":1} done'), { a: 1 });
    assert.equal(extractJsonObject('no json here'), null);
    assert.equal(extractJsonObject('[1,2]'), null);
  });
});

describe('Gemini model fallback chain for the agent loop', () => {
  it('fails over on 429/503 and then sticks with the working model', async () => {
    const seen = [];
    const ai = {
      models: {
        async generateContent({ model }) {
          seen.push(model);
          if (model === 'm1') throw Object.assign(new Error('RESOURCE_EXHAUSTED'), { status: 429 });
          if (model === 'm2') throw Object.assign(new Error('overloaded'), { status: 503 });
          return textTurn('{}');
        },
      },
    };
    const caller = createAgentModelCaller({ ai, models: ['m1', 'm2', 'm3', 'm4'] });
    assert.equal((await caller.generate({ contents: [], config: {} })).model, 'm3');
    assert.equal((await caller.generate({ contents: [], config: {} })).model, 'm3');
    assert.deepEqual(seen, ['m1', 'm2', 'm3', 'm3']);
  });

  it('stops immediately on 401/403 auth failures', async () => {
    const seen = [];
    const ai = { models: { async generateContent({ model }) { seen.push(model); throw Object.assign(new Error('API key not valid'), { status: 400 }); } } };
    const caller = createAgentModelCaller({ ai, models: ['m1', 'm2'] });
    await assert.rejects(() => caller.generate({ contents: [], config: {} }), (e) => /API key not valid/.test(e.message));
    assert.deepEqual(seen, ['m1'], 'no failover after an invalid-key error');

    const seen403 = [];
    const ai403 = { models: { async generateContent({ model }) { seen403.push(model); throw Object.assign(new Error('PERMISSION_DENIED'), { status: 403 }); } } };
    await assert.rejects(() => createAgentModelCaller({ ai: ai403, models: ['m1', 'm2'] }).generate({ contents: [], config: {} }), (e) => e.statusCode === 403);
    assert.deepEqual(seen403, ['m1']);
  });
});

// ── Agent-calls-agent + confirmation gate integration ─────────────────────

describe('Script Agent: agent-calls-agent (runResearchAgent tool) + Docs gate', () => {
  it('invokes the Research sub-agent, retrieves exemplars, writes the script, and pauses the Docs create for approval', async () => {
    const dossier = { topic: 'Kohli 82* MCG', synthesizedReport: { executiveSummary: 'India chased 160.', keyChronology: [{ timestampOrDate: '19th over', eventDescription: 'Back-to-back sixes off Rauf' }] } };
    const researchCalls = [];
    const { provider, executed } = fakeDocsProvider();
    let generateArgs = null;

    const caller = scriptedCaller([
      modelTurn(call('runResearchAgent', { topic: 'Kohli 82* vs Pakistan MCG 2022', focusAngles: ['Rauf sixes'] }), call('retrieveStyleExemplars', { query: 'last over chase' })),
      modelTurn(call('gdocs_create_doc', { title: 'Kohli 82* Script', insertGeneratedOutput: true })),
      textTurn('{"scriptTopic":"Kohli 82* vs Pakistan MCG 2022","needsScript":true,"summary":"Researched and queued a new doc."}'),
    ]);

    const result = await runAgenticScript(
      { user: { sub: 'google-user-a' }, topic: 'Research Kohli 82* MCG, write a Hinglish script and post it to Google Docs', keyPoints: [] },
      {
        caller,
        docsToolsProvider: provider,
        researchRunner: async (args) => { researchCalls.push(args); return dossier; },
        retrieve: async () => [{ id: 'c1', title: 'Cadence', score: 0.9, text: 'Sochiye zara...' }],
        generateScript: async (args) => { generateArgs = args; return sampleScript(args.topic); },
      }
    );

    // Agent-calls-agent
    assert.equal(researchCalls.length, 1);
    assert.equal(researchCalls[0].topic, 'Kohli 82* vs Pakistan MCG 2022');
    const subAgentResponse = caller.requests[1].contents.at(-1).parts[0].functionResponse.response.output;
    assert.equal(subAgentResponse.executiveSummary, 'India chased 160.');

    // Script used the sub-agent dossier + agent exemplars
    assert.equal(generateArgs.researchDossier, dossier);
    assert.equal(generateArgs.styleExemplars[0].id, 'c1');
    assert.equal(generateArgs.topic, 'Kohli 82* vs Pakistan MCG 2022');
    assert.equal(result.script.title, 'Kohli 82* vs Pakistan MCG 2022');

    // Mutation paused behind the gate, never executed
    assert.deepEqual(executed, []);
    const pc = result.pendingConfirmation;
    assert.ok(pc, 'pendingConfirmation must be returned');
    assert.equal(pc.operationType, 'CREATE');
    assert.equal(pc.isDestructive, false);
    assert.equal(pc.targetDocTitle, 'Kohli 82* Script');
    assert.ok(pc.preview.contentToWrite.includes('PART 3: OUTRO (THE CLIMAX & LEGACY)'));
    assert.ok(pc.preview.contentToWrite.includes('Kohli ne Rauf ko six mara.'));

    const stored = peekPendingActions(pc.confirmationToken);
    assert.equal(stored.actions[0].toolName, 'gdocs_create_doc');
    assert.equal(stored.actions[0].args.insertGeneratedOutput, undefined, 'agent-only flag is stripped before MCP');
    assert.ok(stored.actions[0].args.content.startsWith('# Kohli 82* vs Pakistan MCG 2022'));
    assert.equal(stored.state.agent, 'script');

    assert.equal(result.agent.mode, 'agentic');
    assert.deepEqual(result.agent.toolsUsed.sort(), ['gdocs_create_doc', 'retrieveStyleExemplars', 'runResearchAgent'].sort());
  });

  it('handles Docs-only requests (needsScript=false) by skipping generation and proposing a destructive action', async () => {
    const { provider } = fakeDocsProvider({
      readResult: { documentId: 'kohliDoc_123456', title: 'Kohli Research', text: 'notes', characterCount: 5, paragraphs: [], bodyEndIndex: 7 },
    });
    let generated = false;
    const caller = scriptedCaller([
      modelTurn(call('gdocs_list_docs', { query: 'Kohli' })),
      modelTurn(call('gdocs_delete_doc', { documentId: 'kohliDoc_123456' })),
      textTurn('{"scriptTopic":"Kohli","needsScript":false,"summary":"Queued trash."}'),
    ]);
    const result = await runAgenticScript(
      { user: { sub: 'google-user-a' }, topic: "Delete my 'Kohli Research' doc" },
      {
        caller,
        docsToolsProvider: provider,
        generateScript: async () => { generated = true; },
        readDoc: async () => ({ documentId: 'kohliDoc_123456', title: 'Kohli Research', text: 'notes', characterCount: 5, paragraphs: [], bodyEndIndex: 7 }),
      }
    );
    assert.equal(generated, false);
    assert.equal(result.script, null);
    assert.equal(result.pendingConfirmation.operationType, 'DELETE_DOC');
    assert.equal(result.pendingConfirmation.isDestructive, true);
    assert.equal(result.pendingConfirmation.targetDocTitle, 'Kohli Research');
  });
});

describe('Research Agent: agentic mode', () => {
  it('backfills grounding with the deterministic search plan and cleans the topic', async () => {
    const searches = [];
    const registry = {
      webSearch: async (q) => { searches.push(q); return { answer: '', results: [{ title: 'T', url: 'https://espncricinfo.com/x', snippet: 's' }], images: [] }; },
    };
    let synthPrompt = null;
    const { provider } = fakeDocsProvider();
    const caller = scriptedCaller([
      modelTurn(call('gdocs_create_doc', { insertGeneratedOutput: true })),
      textTurn('{"needsDossier":true,"summary":"Queued a new research doc."}'),
    ]);

    const result = await runAgenticResearch(
      { user: { sub: 'google-user-a' }, topic: '2019 WC Final overthrow — save research to Google Docs', preContext: ['Guptill throw'], researchLength: 300 },
      { caller, registry, docsToolsProvider: provider, synthesize: async (_s, user) => { synthPrompt = user; return { synthesizedReport: { executiveSummary: 'Six runs awarded.' } }; } }
    );

    assert.ok(searches.length >= 4, 'deterministic plan backfilled the evidence');
    assert.ok(searches.every((q) => !/google docs/i.test(q)), 'docs instruction never leaks into searches');
    assert.equal(result.dossier.topic, '2019 WC Final overthrow');
    assert.match(synthPrompt, /TOPIC: 2019 WC Final overthrow/);
    assert.equal(result.pendingConfirmation.operationType, 'CREATE');
    assert.equal(result.pendingConfirmation.targetDocTitle, '2019 WC Final overthrow — Research Dossier');
    assert.ok(result.pendingConfirmation.preview.contentToWrite.includes('Six runs awarded.'));
  });

  it('prepares the requested "save to a new Google Doc" when the model forgets to queue it', async () => {
    const registry = {
      webSearch: async () => ({ answer: '', results: [{ title: 'T', url: 'https://espncricinfo.com/x', snippet: 's' }], images: [] }),
    };
    const { provider, executed } = fakeDocsProvider();
    const caller = scriptedCaller([
      modelTurn(call('webSearch', { query: 'Stokes 135 Headingley' }), call('webSearch', { query: 'Leach glasses' })),
      textTurn('{"needsDossier":true,"summary":"Saved the new Google Doc."}'),
    ]);

    const result = await runAgenticResearch(
      { user: { sub: 'google-user-a' }, topic: 'Ben Stokes 135* Headingley', preContext: ['Jack Leach', 'Save the final dossier to a new Google Doc'], researchLength: 300 },
      { caller, registry, docsToolsProvider: provider, synthesize: async () => ({ synthesizedReport: { executiveSummary: 'Stokes hit 135*.' } }) }
    );

    assert.deepEqual(executed, [], 'nothing was written');
    assert.equal(result.pendingConfirmation.operationType, 'CREATE');
    assert.ok(result.pendingConfirmation.preview.contentToWrite.includes('Stokes hit 135*.'));
    assert.ok(result.agent.notices.some((n) => /prepared from your request/.test(n)));
    assert.ok(!result.agent.notices.some((n) => /did not propose/.test(n)));
  });

  it('does not invent a new doc when the user asked to update an existing one', async () => {
    const registry = {
      webSearch: async () => ({ answer: '', results: [{ title: 'T', url: 'https://espncricinfo.com/x', snippet: 's' }], images: [] }),
    };
    const { provider } = fakeDocsProvider();
    const caller = scriptedCaller([textTurn('{"needsDossier":true,"summary":"Done."}')]);
    const result = await runAgenticResearch(
      { user: { sub: 'google-user-a' }, topic: 'Ben Stokes 135* Headingley', preContext: ['Append the new findings to my existing Google Doc on this topic'], researchLength: 300 },
      { caller, registry, docsToolsProvider: provider, synthesize: async () => ({ synthesizedReport: { executiveSummary: 'x' } }) }
    );
    assert.equal(result.pendingConfirmation, null);
    assert.ok(result.agent.notices.some((n) => /did not propose/.test(n)));
  });
});

describe('Generated-output save fallback', () => {
  it('queues a create only for an explicit new-doc save with no create/append queued', () => {
    const base = { generatedMarkdown: '# D', docsAvailable: true, wantsNewDoc: true };
    assert.equal(withGeneratedSaveFallback({ ...base, queued: [] }).autoQueued, true);
    assert.deepEqual(withGeneratedSaveFallback({ ...base, queued: [] }).queued, [{ name: 'gdocs_create_doc', args: { insertGeneratedOutput: true } }]);
    assert.equal(withGeneratedSaveFallback({ ...base, queued: [{ name: 'gdocs_create_doc', args: {} }] }).autoQueued, false);
    assert.equal(withGeneratedSaveFallback({ ...base, queued: [{ name: 'gdocs_append_text', args: {} }] }).autoQueued, false);
    assert.equal(withGeneratedSaveFallback({ ...base, queued: [], wantsNewDoc: false }).autoQueued, false);
    assert.equal(withGeneratedSaveFallback({ ...base, queued: [], generatedMarkdown: null }).autoQueued, false);
    assert.equal(withGeneratedSaveFallback({ ...base, queued: [], docsAvailable: false }).autoQueued, false);
  });

  it('distinguishes new-doc saves from existing-doc updates', () => {
    assert.equal(requestsNewDocForGeneratedOutput(['Save the final dossier to a new Google Doc']), true);
    assert.equal(requestsNewDocForGeneratedOutput(['Save the final script to a new Google Doc']), true);
    assert.equal(requestsNewDocForGeneratedOutput(['Append this script to my existing Google Doc on this topic']), false);
    assert.equal(requestsNewDocForGeneratedOutput(['Read my research notes from Google Docs first']), false);
  });
});

describe('Google Docs intent detection', () => {
  it('detects natural Docs instructions but not "documentary"', () => {
    assert.equal(detectDocsIntent(['2019 WC Final overthrow — save research to Google Docs']).requested, true);
    assert.equal(detectDocsIntent(["Read my 'Kohli Research' doc, write a Hinglish script"]).requested, true);
    assert.equal(detectDocsIntent(["Update my 'Stokes Script' doc and delete the outro"]).requested, true);
    assert.equal(detectDocsIntent(['Write a gripping documentary on Dhoni 2011']).requested, false);
    assert.equal(detectDocsIntent(['Ben Stokes 135* Headingley', 'Jack Leach cleaning glasses']).requested, false);
  });

  it('recognises explicit requests to save the generated dossier/script', () => {
    assert.equal(requestsGeneratedOutputSave(['Save the final dossier to a new Google Doc']), true);
    assert.equal(requestsGeneratedOutputSave(['Append the new findings to my existing Google Doc on this topic']), true);
    assert.equal(requestsGeneratedOutputSave(['Kohli 82*', 'Save the final script to a new Google Doc']), true);
    assert.equal(requestsGeneratedOutputSave(['Read my research notes from Google Docs first']), false);
    assert.equal(requestsGeneratedOutputSave(['Use my research notes from Google Docs']), false);
    assert.equal(requestsGeneratedOutputSave(["Read my 'Kohli Research' doc, write a Hinglish script"]), false);
    assert.equal(requestsGeneratedOutputSave(['Write a research-heavy documentary script', undefined, '']), false);
  });

  it('strips Docs clauses while keeping the cricket topic intact', () => {
    assert.equal(stripDocsInstructions('2019 WC Final overthrow — save research to Google Docs'), '2019 WC Final overthrow');
    assert.equal(stripDocsInstructions('India and Pakistan 2022 thriller, then post it to Google Docs'), 'India and Pakistan 2022 thriller');
    assert.equal(stripDocsInstructions('Save to Google Docs'), null);
    assert.deepEqual(partitionDocsLines(['Rauf sixes', 'Save this dossier to Google Docs']), { topical: ['Rauf sixes'], instructions: ['Save this dossier to Google Docs'] });
  });
});
