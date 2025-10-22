import { Router } from 'express';
import { ScannerController } from '../controllers/scanner.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

/**
 * POST /api/v1/scan/ticket
 * Scan a ticket at the gate (requires authentication)
 * Headers: Authorization: Bearer <privy_access_token>
 * Body: { ticketId, eventId, attendanceMetadataURI }
 */
router.post('/ticket', authenticate, ScannerController.scanTicket);

/**
 * POST /api/v1/scan/verify
 * Verify a ticket without scanning it
 * Body: { ticketId }
 */
router.post('/verify', ScannerController.verifyTicket);

/**
 * GET /api/v1/scan/event/:eventId
 * Get scan history for an event
 */
router.get('/event/:eventId', ScannerController.getEventScans);

/**
 * GET /api/v1/scan/ticket/:ticketId
 * Get scan history for a specific ticket
 */
router.get('/ticket/:ticketId', ScannerController.getTicketScans);

/**
 * GET /api/v1/scan/attendance/my-nfts
 * Get attendance NFTs for the authenticated user
 * Headers: Authorization: Bearer <privy_access_token>
 */
router.get('/attendance/my-nfts', authenticate, ScannerController.getMyAttendanceNFTs);

/**
 * GET /api/v1/scan/attendance/event/:eventId
 * Get attendance NFTs for a specific event
 */
router.get('/attendance/event/:eventId', ScannerController.getEventAttendanceNFTs);

export default router;
