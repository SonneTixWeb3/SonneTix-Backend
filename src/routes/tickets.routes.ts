import { Router } from 'express';
import { TicketsController } from '../controllers/tickets.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

/**
 * POST /api/v1/tickets/mint
 * Mint tickets for an event (requires organizer authentication)
 * Headers: Authorization: Bearer <privy_access_token>
 * Body: { eventId, quantity, ticketType, price, metadataURI }
 */
router.post('/mint', authenticate, TicketsController.mintTickets);

/**
 * GET /api/v1/tickets
 * Get all tickets with optional filters
 * Query: ?eventId=123&status=AVAILABLE&ticketType=VIP
 */
router.get('/', TicketsController.getAllTickets);

/**
 * GET /api/v1/tickets/my-tickets
 * Get tickets owned by the authenticated user
 * Headers: Authorization: Bearer <privy_access_token>
 */
router.get('/my-tickets', authenticate, TicketsController.getMyTickets);

/**
 * GET /api/v1/tickets/event/:eventId
 * Get all tickets for a specific event
 */
router.get('/event/:eventId', TicketsController.getTicketsByEvent);

/**
 * GET /api/v1/tickets/:id
 * Get a single ticket by ID
 */
router.get('/:id', TicketsController.getTicketById);

/**
 * POST /api/v1/tickets/:id/purchase
 * Purchase a ticket (requires authentication)
 * Headers: Authorization: Bearer <privy_access_token>
 */
router.post('/:id/purchase', authenticate, TicketsController.purchaseTicket);

/**
 * POST /api/v1/tickets/:id/transfer
 * Transfer a ticket to another user (requires authentication)
 * Headers: Authorization: Bearer <privy_access_token>
 * Body: { toAddress }
 */
router.post('/:id/transfer', authenticate, TicketsController.transferTicket);

export default router;
