// researchAgent/tools/toolDeclarations.js
// Gemini function declarations + validated executors for the Research Agent's
// local cricket tools (backed by toolRegistry.js). Arguments from the model are
// validated and clamped before any Tavily call is made.

import { toolRegistry } from './toolRegistry.js';

const MAX_ARG = 200;
const SNIPPET_LIMIT = 300;

const str = (v, field) => {
  if (typeof v !== 'string' || !v.trim()) throw new Error(`"${field}" must be a non-empty string.`);
  return v.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, MAX_ARG);
};

/** Condensed search results for the model (keeps tokens bounded). */
export function condenseSearchForModel(result) {
  return {
    answer: String(result?.answer || '').slice(0, 600),
    results: (result?.results || []).slice(0, 6).map((r) => ({
      title: r.title,
      url: r.url,
      snippet: String(r.snippet || '').slice(0, SNIPPET_LIMIT),
    })),
    imageCount: (result?.images || []).length,
  };
}

const STRING = (description) => ({ type: 'STRING', description });

/**
 * Builds AgentTool entries for the research tools.
 * @param {object} [opts]
 * @param {object} [opts.registry] - injectable tool implementations (tests)
 * @param {boolean} [opts.includeMedia]
 */
export function buildResearchAgentTools({ registry = toolRegistry, includeMedia = false } = {}) {
  const searchTool = (name, description, properties, required, toArgs, toLabel) => ({
    declaration: {
      name,
      description,
      parameters: { type: 'OBJECT', properties, required },
    },
    kind: 'local',
    describe: (args) => {
      try { return toLabel(args); } catch { return name; }
    },
    execute: async (args) => {
      const fn = registry[name];
      if (typeof fn !== 'function') throw new Error(`Tool ${name} is not available.`);
      const { callArgs, label } = toArgs(args);
      const result = await fn(...callArgs);
      return { ...result, label };
    },
    toModel: condenseSearchForModel,
    timeoutMs: 20000,
  });

  return {
    webSearch: searchTool(
      'webSearch',
      'Live web search (Tavily) for cricket facts, match reports, scorecards and context. Use precise queries.',
      {
        query: STRING('Search query, e.g. "2019 World Cup final overthrow law 19.8 Dharmasena".'),
        includeImages: { type: 'BOOLEAN', description: 'Also fetch match photographs.' },
        maxResults: { type: 'INTEGER', description: 'Results to fetch (1-8, default 5).', minimum: 1, maximum: 8 },
      },
      ['query'],
      (a) => {
        const query = str(a.query, 'query');
        const max = Number.isInteger(a.maxResults) ? Math.min(8, Math.max(1, a.maxResults)) : 5;
        return { callArgs: [query, includeMedia && a.includeImages === true, max], label: query };
      },
      (a) => `Web search: ${String(a.query || '').slice(0, 100)}`
    ),
    getPlayerStats: searchTool(
      'getPlayerStats',
      'Targeted stats search (ESPNcricinfo / HowStat) for one player in a specific series or match.',
      { playerName: STRING('Player name, e.g. "Ben Stokes".'), matchContext: STRING('Series or match, e.g. "2019 ICC World Cup final".') },
      ['playerName', 'matchContext'],
      (a) => {
        const p = str(a.playerName, 'playerName');
        const m = str(a.matchContext, 'matchContext');
        return { callArgs: [p, m], label: `${p} stats ${m}` };
      },
      (a) => `Player stats: ${a.playerName} (${a.matchContext})`
    ),
    getPreMatchForm: searchTool(
      'getPreMatchForm',
      'How a player was performing in the matches BEFORE the main event.',
      { playerName: STRING('Player name.'), priorPeriod: STRING('Period, e.g. "3 matches before the 2019 World Cup final".') },
      ['playerName', 'priorPeriod'],
      (a) => {
        const p = str(a.playerName, 'playerName');
        const period = str(a.priorPeriod, 'priorPeriod');
        return { callArgs: [p, period], label: `${p} form ${period}` };
      },
      (a) => `Pre-match form: ${a.playerName}`
    ),
    getPlayerQuotes: searchTool(
      'getPlayerQuotes',
      'Verified quotes from press conferences / interviews for a player, coach or official.',
      { playerOrPersonName: STRING('Person name.'), matchContext: STRING('When, e.g. "after the 2019 World Cup final".') },
      ['playerOrPersonName', 'matchContext'],
      (a) => {
        const p = str(a.playerOrPersonName, 'playerOrPersonName');
        const m = str(a.matchContext, 'matchContext');
        return { callArgs: [p, m], label: `${p} quotes ${m}` };
      },
      (a) => `Quotes: ${a.playerOrPersonName}`
    ),
    getMatchConditions: searchTool(
      'getMatchConditions',
      'Pitch report, weather and ground conditions for a venue on a date.',
      { venue: STRING('Venue, e.g. "Lord\'s".'), matchDate: STRING('Date, e.g. "14 July 2019".') },
      ['venue', 'matchDate'],
      (a) => {
        const v = str(a.venue, 'venue');
        const d = str(a.matchDate, 'matchDate');
        return { callArgs: [v, d], label: `${v} conditions ${d}` };
      },
      (a) => `Conditions: ${a.venue} ${a.matchDate}`
    ),
  };
}

/** Converts successful research tool results into synthesizer search blocks. */
export function collectSearchEvidence(toolResults) {
  const researchTools = new Set(['webSearch', 'getPlayerStats', 'getPreMatchForm', 'getPlayerQuotes', 'getMatchConditions']);
  return (toolResults || [])
    .filter((r) => researchTools.has(r.name) && !r.error && Array.isArray(r.result?.results))
    .map((r) => ({
      query: r.result.label || r.name,
      results: r.result.results,
      images: r.result.images || [],
    }));
}
