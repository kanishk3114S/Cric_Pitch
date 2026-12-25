// controllers/agent.controller.js
// Human-in-the-loop endpoint: approve or reject a pending Google Docs change.

import { resolveConfirmation } from '../agents/docsActionGate.js';
import { assertDocsAuthorization } from '../middleware/auth.js';

// ── POST /api/v1/agent/confirm-action ─────────────────────────────────────
export async function confirmAgentAction(req, res, next) {
  try {
    const { confirmationToken, approved } = req.sanitized;
    // Skipping needs no Google access; approving runs with this user's own credentials.
    if (approved) assertDocsAuthorization(req);
    const result = await resolveConfirmation({
      token: confirmationToken,
      approved,
      user: req.user,
      docsAuth: req.docsCredentials,
    });

    console.log(`📝 Docs action ${approved ? 'approved' : 'skipped'} [Req: ${req.id || 'direct'}]: ${result.operationType} (${result.toolName})`);

    res.status(200).json({
      success: true,
      data: result,
      message: result.message,
    });
  } catch (error) {
    next(error);
  }
}
