import { Router } from 'express';
import { AuthController } from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

/**
 * POST /api/v1/auth/login
 * Authenticate user with Privy access token
 * Body: { accessToken: string }
 */
router.post('/login', AuthController.login);

/**
 * GET /api/v1/auth/me
 * Get current user profile (requires authentication)
 * Headers: Authorization: Bearer <privy_access_token>
 */
router.get('/me', authenticate, AuthController.me);

/**
 * PUT /api/v1/auth/profile
 * Update user profile (requires authentication)
 * Headers: Authorization: Bearer <privy_access_token>
 * Body: { email?: string }
 */
router.put('/profile', authenticate, AuthController.updateProfile);

/**
 * POST /api/v1/auth/become-organizer
 * Request to become an organizer (requires authentication)
 * Headers: Authorization: Bearer <privy_access_token>
 * Body: { companyName?: string }
 */
router.post('/become-organizer', authenticate, AuthController.becomeOrganizer);

/**
 * POST /api/v1/auth/logout
 * Logout (client should clear Privy session)
 * Headers: Authorization: Bearer <privy_access_token>
 */
router.post('/logout', authenticate, AuthController.logout);

export default router;
