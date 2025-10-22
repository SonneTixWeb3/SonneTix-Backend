import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import blockchainService from '../services/blockchain.service';

const prisma = new PrismaClient();

export class EventsController {
  /**
   * Create a new event
   * POST /api/v1/events
   * Body: { name, description, location, startDate, endDate, category, imageUrl, totalTickets }
   */
  static async createEvent(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      if (req.user.role !== 'ORGANIZER') {
        res.status(403).json({
          success: false,
          error: 'Only organizers can create events',
        });
        return;
      }

      const {
        name,
        description,
        location,
        startDate,
        endDate,
        category,
        imageUrl,
        totalTickets,
      } = req.body;

      // Validation
      if (!name || !location || !startDate || !endDate || !totalTickets) {
        res.status(400).json({
          success: false,
          error: 'Missing required fields: name, location, startDate, endDate, totalTickets',
        });
        return;
      }

      // Get organizer profile
      const organizer = await prisma.organizer.findUnique({
        where: { userId: req.user.id },
      });

      if (!organizer) {
        res.status(404).json({
          success: false,
          error: 'Organizer profile not found',
        });
        return;
      }

      // Create event in database
      const event = await prisma.event.create({
        data: {
          name,
          description: description || '',
          location,
          startDate: new Date(startDate),
          endDate: new Date(endDate),
          category: category || 'OTHER',
          imageUrl: imageUrl || '',
          totalTickets,
          ticketsSold: 0,
          status: 'DRAFT',
          organizerId: organizer.id,
        },
        include: {
          organizer: {
            include: {
              user: true,
            },
          },
        },
      });

      res.status(201).json({
        success: true,
        data: event,
      });
    } catch (error) {
      console.error('Create event error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create event',
      });
    }
  }

  /**
   * Get all events with optional filters
   * GET /api/v1/events?status=PUBLISHED&category=CONCERT&organizerId=123
   */
  static async getAllEvents(req: Request, res: Response): Promise<void> {
    try {
      const { status, category, organizerId, search } = req.query;

      const where: any = {};

      if (status) {
        where.status = status;
      }

      if (category) {
        where.category = category;
      }

      if (organizerId) {
        where.organizerId = organizerId;
      }

      if (search) {
        where.OR = [
          { name: { contains: search as string, mode: 'insensitive' } },
          { description: { contains: search as string, mode: 'insensitive' } },
          { location: { contains: search as string, mode: 'insensitive' } },
        ];
      }

      const events = await prisma.event.findMany({
        where,
        include: {
          organizer: {
            include: {
              user: true,
            },
          },
          vault: true,
          tickets: {
            take: 5,
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      res.status(200).json({
        success: true,
        data: events,
        count: events.length,
      });
    } catch (error) {
      console.error('Get all events error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch events',
      });
    }
  }

  /**
   * Get a single event by ID
   * GET /api/v1/events/:id
   */
  static async getEventById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const event = await prisma.event.findUnique({
        where: { id },
        include: {
          organizer: {
            include: {
              user: true,
            },
          },
          vault: {
            include: {
              investments: {
                include: {
                  investor: true,
                },
              },
            },
          },
          tickets: {
            include: {
              sales: true,
            },
          },
          scans: true,
        },
      });

      if (!event) {
        res.status(404).json({
          success: false,
          error: 'Event not found',
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: event,
      });
    } catch (error) {
      console.error('Get event by ID error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch event',
      });
    }
  }

  /**
   * Update an event
   * PUT /api/v1/events/:id
   * Body: { name?, description?, location?, startDate?, endDate?, category?, imageUrl?, status? }
   */
  static async updateEvent(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      const { id } = req.params;
      const updateData = req.body;

      // Check if event exists and belongs to the organizer
      const event = await prisma.event.findUnique({
        where: { id },
        include: {
          organizer: true,
        },
      });

      if (!event) {
        res.status(404).json({
          success: false,
          error: 'Event not found',
        });
        return;
      }

      if (event.organizer.userId !== req.user.id && req.user.role !== 'ADMIN') {
        res.status(403).json({
          success: false,
          error: 'You do not have permission to update this event',
        });
        return;
      }

      // Prepare update data
      const dataToUpdate: any = {};
      if (updateData.name) dataToUpdate.name = updateData.name;
      if (updateData.description !== undefined) dataToUpdate.description = updateData.description;
      if (updateData.location) dataToUpdate.location = updateData.location;
      if (updateData.startDate) dataToUpdate.startDate = new Date(updateData.startDate);
      if (updateData.endDate) dataToUpdate.endDate = new Date(updateData.endDate);
      if (updateData.category) dataToUpdate.category = updateData.category;
      if (updateData.imageUrl !== undefined) dataToUpdate.imageUrl = updateData.imageUrl;
      if (updateData.status) dataToUpdate.status = updateData.status;

      // Update event
      const updatedEvent = await prisma.event.update({
        where: { id },
        data: dataToUpdate,
        include: {
          organizer: {
            include: {
              user: true,
            },
          },
        },
      });

      res.status(200).json({
        success: true,
        data: updatedEvent,
      });
    } catch (error) {
      console.error('Update event error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update event',
      });
    }
  }

  /**
   * Delete an event
   * DELETE /api/v1/events/:id
   */
  static async deleteEvent(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      const { id } = req.params;

      // Check if event exists and belongs to the organizer
      const event = await prisma.event.findUnique({
        where: { id },
        include: {
          organizer: true,
        },
      });

      if (!event) {
        res.status(404).json({
          success: false,
          error: 'Event not found',
        });
        return;
      }

      if (event.organizer.userId !== req.user.id && req.user.role !== 'ADMIN') {
        res.status(403).json({
          success: false,
          error: 'You do not have permission to delete this event',
        });
        return;
      }

      // Can only delete DRAFT events
      if (event.status !== 'DRAFT') {
        res.status(400).json({
          success: false,
          error: 'Can only delete events in DRAFT status',
        });
        return;
      }

      await prisma.event.delete({
        where: { id },
      });

      res.status(200).json({
        success: true,
        message: 'Event deleted successfully',
      });
    } catch (error) {
      console.error('Delete event error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete event',
      });
    }
  }

  /**
   * Publish an event (change status from DRAFT to PUBLISHED)
   * POST /api/v1/events/:id/publish
   */
  static async publishEvent(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      const { id } = req.params;

      // Check if event exists and belongs to the organizer
      const event = await prisma.event.findUnique({
        where: { id },
        include: {
          organizer: {
            include: {
              user: true,
            },
          },
          vault: true,
        },
      });

      if (!event) {
        res.status(404).json({
          success: false,
          error: 'Event not found',
        });
        return;
      }

      if (event.organizer.userId !== req.user.id && req.user.role !== 'ADMIN') {
        res.status(403).json({
          success: false,
          error: 'You do not have permission to publish this event',
        });
        return;
      }

      if (event.status !== 'DRAFT') {
        res.status(400).json({
          success: false,
          error: 'Event is already published',
        });
        return;
      }

      // Update event status to PUBLISHED
      const updatedEvent = await prisma.event.update({
        where: { id },
        data: {
          status: 'PUBLISHED',
        },
        include: {
          organizer: {
            include: {
              user: true,
            },
          },
          vault: true,
        },
      });

      // If event has a vault, register event in GateScanner contract
      if (event.vault && event.organizer.user) {
        try {
          await blockchainService.registerEvent(
            event.id,
            event.vault.id,
            event.organizer.user.walletAddress
          );
        } catch (blockchainError) {
          console.error('Failed to register event on blockchain:', blockchainError);
          // Continue even if blockchain registration fails
        }
      }

      res.status(200).json({
        success: true,
        data: updatedEvent,
      });
    } catch (error) {
      console.error('Publish event error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to publish event',
      });
    }
  }

  /**
   * Get events created by the authenticated organizer
   * GET /api/v1/events/my-events
   */
  static async getMyEvents(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      if (req.user.role !== 'ORGANIZER') {
        res.status(403).json({
          success: false,
          error: 'Only organizers can access this endpoint',
        });
        return;
      }

      const organizer = await prisma.organizer.findUnique({
        where: { userId: req.user.id },
      });

      if (!organizer) {
        res.status(404).json({
          success: false,
          error: 'Organizer profile not found',
        });
        return;
      }

      const events = await prisma.event.findMany({
        where: {
          organizerId: organizer.id,
        },
        include: {
          organizer: {
            include: {
              user: true,
            },
          },
          vault: true,
          tickets: {
            take: 5,
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      res.status(200).json({
        success: true,
        data: events,
        count: events.length,
      });
    } catch (error) {
      console.error('Get my events error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch events',
      });
    }
  }
}
