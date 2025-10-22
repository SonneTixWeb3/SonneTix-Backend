import { Router } from 'express';
import { VaultsController } from '../controllers/vaults.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

/**
 * POST /api/v1/vaults
 * Create a new vault for an event (requires organizer authentication)
 * Headers: Authorization: Bearer <privy_access_token>
 * Body: { eventId, loanAmount, yieldRate, fundingDurationDays }
 */
router.post('/', authenticate, VaultsController.createVault);

/**
 * GET /api/v1/vaults
 * Get all vaults with optional filters
 * Query: ?status=FUNDING&eventId=123
 */
router.get('/', VaultsController.getAllVaults);

/**
 * GET /api/v1/vaults/my-vaults
 * Get vaults for events created by the authenticated organizer
 * Headers: Authorization: Bearer <privy_access_token>
 */
router.get('/my-vaults', authenticate, VaultsController.getMyVaults);

/**
 * GET /api/v1/vaults/:id
 * Get a single vault by ID
 */
router.get('/:id', VaultsController.getVaultById);

/**
 * POST /api/v1/vaults/:id/fund
 * Fund a vault (investor invests in vault)
 * Headers: Authorization: Bearer <privy_access_token>
 * Body: { amount }
 */
router.post('/:id/fund', authenticate, VaultsController.fundVault);

/**
 * POST /api/v1/vaults/:id/settle
 * Settle a vault after event completion (requires organizer/admin authentication)
 * Headers: Authorization: Bearer <privy_access_token>
 * Body: { totalRevenue }
 */
router.post('/:id/settle', authenticate, VaultsController.settleVault);

export default router;
