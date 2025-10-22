import { Router } from 'express';
import { EventsController } from '../controllers/events.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();

/**
 * POST /api/v1/events
 * Create a new event (requires organizer authentication)
 * Headers: Authorization: Bearer <privy_access_token>
 * Body: { name, description, location, startDate, endDate, category, imageUrl, totalTickets }
 */
router.post('/', authenticate, EventsController.createEvent);

/**
 * GET /api/v1/events
 * Get all events with optional filters
 * Query: ?status=PUBLISHED&category=CONCERT&organizerId=123&search=keyword
 */
router.get('/', EventsController.getAllEvents);

/**
 * GET /api/v1/events/my-events
 * Get events created by the authenticated organizer
 * Headers: Authorization: Bearer <privy_access_token>
 */
router.get('/my-events', authenticate, EventsController.getMyEvents);

/**
 * GET /api/v1/events/:id
 * Get a single event by ID
 */
router.get('/:id', EventsController.getEventById);

/**
 * PUT /api/v1/events/:id
 * Update an event (requires organizer authentication)
 * Headers: Authorization: Bearer <privy_access_token>
 * Body: { name?, description?, location?, startDate?, endDate?, category?, imageUrl?, status? }
 */
router.put('/:id', authenticate, EventsController.updateEvent);

/**
 * DELETE /api/v1/events/:id
 * Delete an event (requires organizer authentication, only DRAFT events)
 * Headers: Authorization: Bearer <privy_access_token>
 */
router.delete('/:id', authenticate, EventsController.deleteEvent);

/**
 * POST /api/v1/events/:id/publish
 * Publish an event (change status from DRAFT to PUBLISHED)
 * Headers: Authorization: Bearer <privy_access_token>
 */
router.post('/:id/publish', authenticate, EventsController.publishEvent);

export default router;
