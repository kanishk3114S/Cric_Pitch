// routes/agent.routes.js
// Agentic control endpoints (human-in-the-loop confirmation of Google Docs changes).

import { Router } from 'express';
import { confirmAgentAction } from '../controllers/agent.controller.js';
import { validateConfirmActionInput } from '../middleware/validator.js';
import { docsConfirmLimiter } from '../middleware/rateLimiter.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

// POST /api/v1/agent/confirm-action → approve / skip a pending Google Docs mutation
router.post('/confirm-action', requireAuth, docsConfirmLimiter, validateConfirmActionInput, confirmAgentAction);

export default router;
