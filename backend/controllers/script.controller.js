import { generateHinglishScript, runAgenticScript } from '../scriptAgent/script.agent.js';
import { AppError } from '../utils/AppError.js';
import { detectDocsIntent, stripDocsInstructions, partitionDocsLines } from '../agents/docsIntent.js';
import { buildDeterministicAgentSummary } from '../agents/agentRun.js';
import { isGoogleDocsConfigured } from '../mcp/mcpClient.js';
import { assertDocsAuthorization } from '../middleware/auth.js';

const DOCS_NOT_CONFIGURED_NOTICE =
  'Your prompt asked for a Google Docs action, but Google Docs integration is not configured on the server. The script was generated locally only.';

export async function generateScriptController(req, res, next) {
  try {
    const { topic, keyPoints = [], researchDossier = null, agentPrompt = '' } = req.sanitized || req.body;

    if (!topic || typeof topic !== 'string' || topic.trim().length === 0) {
      throw new AppError('Topic is required and must be a non-empty string.', 400);
    }

    const cleanPoints = Array.isArray(keyPoints) ? keyPoints : [keyPoints].filter(Boolean);
    const intent = detectDocsIntent([topic, ...cleanPoints, agentPrompt]);
    const agentic = intent.requested || Boolean(agentPrompt);

    // ── Fast deterministic path (v2.0 behaviour, unchanged) ──
    if (!agentic) {
      console.log(`🎬 Script generation started [Req: ${req.id || 'direct'}]: "${topic}"`);
      const scriptResult = await generateHinglishScript({
        topic: topic.trim(),
        keyPoints: cleanPoints,
        researchDossier
      });
      return res.status(200).json({
        success: true,
        message: 'Hinglish match script successfully generated',
        data: scriptResult
      });
    }

    // ── Docs requested but integration absent: degrade gracefully ──
    if (!isGoogleDocsConfigured() && !agentPrompt) {
      const cleanTopic = stripDocsInstructions(topic.trim()) || topic.trim();
      const { topical } = partitionDocsLines(cleanPoints);
      const scriptResult = await generateHinglishScript({ topic: cleanTopic, keyPoints: topical, researchDossier });
      return res.status(200).json({
        success: true,
        message: 'Hinglish match script successfully generated (Google Docs unavailable)',
        data: {
          ...scriptResult,
          scriptGenerated: true,
          agent: buildDeterministicAgentSummary({ notices: [DOCS_NOT_CONFIGURED_NOTICE], docsRequested: true, docsAvailable: false }),
          pendingConfirmation: null,
        }
      });
    }

    // Ask for Docs permission before spending a long agent run on a request that needs it.
    if (intent.requested && isGoogleDocsConfigured()) assertDocsAuthorization(req);

    // ── Agentic path: Gemini tool loop + sub-agent + Docs MCP + confirmation gate ──
    console.log(`🤖 Agentic script run started [Req: ${req.id || 'direct'}]: "${topic}"`);
    const { script, agent, pendingConfirmation } = await runAgenticScript({
      topic: topic.trim(),
      keyPoints: cleanPoints,
      researchDossier,
      agentPrompt,
      docsRequested: intent.requested,
      user: req.user,
      docsAuth: req.docsCredentials,
    });

    res.status(200).json({
      success: true,
      message: pendingConfirmation
        ? 'Agent run complete. A Google Docs change is waiting for your approval.'
        : script ? 'Hinglish match script successfully generated' : 'Agent run complete.',
      data: {
        ...(script || {}),
        scriptGenerated: Boolean(script),
        agent,
        pendingConfirmation,
      }
    });
  } catch (error) {
    next(error);
  }
}
