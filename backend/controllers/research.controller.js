// controllers/research.controller.js
// Controllers are just the "traffic cop" — they receive the HTTP request,
// pull out what's needed, call the agent/service, and send back a response.

import { runResearchAgent, runAgenticResearch } from '../researchAgent/agent.js';
import { streamDossierAsPDF } from '../services/pdf.service.js';
import { AppError } from '../utils/AppError.js';
import { detectDocsIntent, stripDocsInstructions, partitionDocsLines } from '../agents/docsIntent.js';
import { buildDeterministicAgentSummary } from '../agents/agentRun.js';
import { isGoogleDocsConfigured } from '../mcp/mcpClient.js';
import { assertDocsAuthorization } from '../middleware/auth.js';

const DOCS_NOT_CONFIGURED_NOTICE =
  'Your prompt asked for a Google Docs action, but Google Docs integration is not configured on the server. The dossier was generated locally only.';

// ── POST /api/v1/research/generate ────────────────────────────────────────
export const generateResearch = async (req, res, next) => {
  try {
    const { topic, preContext, researchLength, includeMedia, agentPrompt } = req.sanitized || req.body;

    if (!topic || typeof topic !== 'string' || topic.trim() === '') {
      throw new AppError('A research topic is required.', 400);
    }

    const options = {
      topic: topic.trim(),
      preContext: preContext || [],
      researchLength: researchLength || 500,
      includeMedia: includeMedia === true,
    };

    const intent = detectDocsIntent([options.topic, ...options.preContext, agentPrompt]);
    const agentic = intent.requested || Boolean(agentPrompt);

    // ── Fast deterministic path (v2.0 behaviour, unchanged) ──
    if (!agentic) {
      console.log(`🔎 Research started [Req: ${req.id || 'direct'}]: "${options.topic}"`);
      const dossier = await runResearchAgent(options);
      return res.status(200).json({
        success: true,
        data: { dossier },
        message: 'Research dossier compiled successfully.',
      });
    }

    // ── Docs requested but integration absent: degrade gracefully ──
    if (!isGoogleDocsConfigured() && !agentPrompt) {
      const cleanTopic = stripDocsInstructions(options.topic) || options.topic;
      const { topical } = partitionDocsLines(options.preContext);
      console.log(`🔎 Research started (Docs unavailable) [Req: ${req.id || 'direct'}]: "${cleanTopic}"`);
      const dossier = await runResearchAgent({ ...options, topic: cleanTopic, preContext: topical });
      return res.status(200).json({
        success: true,
        data: {
          dossier,
          agent: buildDeterministicAgentSummary({ notices: [DOCS_NOT_CONFIGURED_NOTICE], docsRequested: true, docsAvailable: false }),
          pendingConfirmation: null,
        },
        message: 'Research dossier compiled successfully (Google Docs unavailable).',
      });
    }

    // Ask for Docs permission before spending a long agent run on a request that needs it.
    if (intent.requested && isGoogleDocsConfigured()) assertDocsAuthorization(req);

    // ── Agentic path: Gemini tool loop + Google Docs MCP + confirmation gate ──
    console.log(`🤖 Agentic research started [Req: ${req.id || 'direct'}]: "${options.topic}"`);
    const result = await runAgenticResearch({
      ...options,
      agentPrompt: agentPrompt || '',
      docsRequested: intent.requested,
      user: req.user,
      docsAuth: req.docsCredentials,
    });

    res.status(200).json({
      success: true,
      data: result,
      message: result.pendingConfirmation
        ? 'Research complete. A Google Docs change is waiting for your approval.'
        : 'Research dossier compiled successfully.',
    });

  } catch (error) {
    next(error); // Passes error to our global errorHandler
  }
};


// ── POST /api/v1/research/export-pdf ──────────────────────────────────────
export const exportResearchPDF = async (req, res, next) => {
  try {
    const { dossier } = req.sanitized || req.body;

    if (!dossier) {
      throw new AppError('No dossier data provided for PDF export.', 400);
    }

    // Set headers so browser downloads it as a file
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="CricScript-Research.pdf"`);

    // Stream PDF directly into the response — no temp files saved on disk!
    streamDossierAsPDF(dossier, res);

  } catch (error) {
    next(error);
  }
};
