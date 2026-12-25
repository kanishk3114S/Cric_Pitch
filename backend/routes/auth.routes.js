// routes/auth.routes.js
// Public Google sign-in endpoints (stateless, cookie-only sessions).

import { Router } from 'express';
import { getCurrentUser, handleGoogleCallback, logout, startGoogleSignIn } from '../controllers/auth.controller.js';
import { authLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// Responses carry identity or cookies: never cache them.
router.use((req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// GET /api/v1/auth/google?redirectTo=/research&mode=connect-docs
router.get('/google', authLimiter, startGoogleSignIn);
router.get('/google/callback', authLimiter, handleGoogleCallback);
router.get('/me', getCurrentUser);
router.post('/logout', authLimiter, logout);

export default router;
