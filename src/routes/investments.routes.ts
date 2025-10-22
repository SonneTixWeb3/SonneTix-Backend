import { Router } from 'express';
import { InvestmentsController } from '../controllers/investments.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

/**
 * GET /api/v1/investments
 * Get all investments with optional filters
 * Query: ?vaultId=123&status=FUNDED&investorId=456
 */
router.get('/', InvestmentsController.getAllInvestments);

/**
 * GET /api/v1/investments/my-investments
 * Get investments made by the authenticated user
 * Headers: Authorization: Bearer <privy_access_token>
 */
router.get('/my-investments', authenticate, InvestmentsController.getMyInvestments);

/**
 * GET /api/v1/investments/portfolio/summary
 * Get investment portfolio summary for the authenticated user
 * Headers: Authorization: Bearer <privy_access_token>
 */
router.get('/portfolio/summary', authenticate, InvestmentsController.getPortfolioSummary);

/**
 * GET /api/v1/investments/vault/:vaultId
 * Get investments for a specific vault
 */
router.get('/vault/:vaultId', InvestmentsController.getInvestmentsByVault);

/**
 * GET /api/v1/investments/:id
 * Get a single investment by ID
 */
router.get('/:id', InvestmentsController.getInvestmentById);

/**
 * POST /api/v1/investments/:id/cancel
 * Cancel an investment (only PENDING investments)
 * Headers: Authorization: Bearer <privy_access_token>
 */
router.post('/:id/cancel', authenticate, InvestmentsController.cancelInvestment);

export default router;
