import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import blockchainService from '../services/blockchain.service';

const prisma = new PrismaClient();

export class TicketsController {
  /**
   * Mint tickets for an event
   * POST /api/v1/tickets/mint
   * Body: { eventId, quantity, ticketType, price, metadataURI }
   */
  static async mintTickets(req: Request, res: Response): Promise<void> {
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
          error: 'Only organizers can mint tickets',
        });
        return;
      }

      const { eventId, quantity, ticketType, price, metadataURI } = req.body;

      // Validation
      if (!eventId || !quantity || !ticketType || !price) {
        res.status(400).json({
          success: false,
          error: 'Missing required fields: eventId, quantity, ticketType, price',
        });
        return;
      }

      // Check if event exists and belongs to the organizer
      const event = await prisma.event.findUnique({
        where: { id: eventId },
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

      if (event.organizer.userId !== req.user.id) {
        res.status(403).json({
          success: false,
          error: 'You do not have permission to mint tickets for this event',
        });
        return;
      }

      // Mint tickets on blockchain
      let tokenIds: number[];
      try {
        tokenIds = await blockchainService.mintTickets(
          eventId,
          quantity,
          ticketType,
          price,
          metadataURI || ''
        );
      } catch (blockchainError) {
        console.error('Blockchain minting error:', blockchainError);
        res.status(500).json({
          success: false,
          error: 'Failed to mint tickets on blockchain',
        });
        return;
      }

      // Create ticket records in database
      const tickets = [];
      for (let i = 0; i < quantity; i++) {
        const ticket = await prisma.ticketNFT.create({
          data: {
            eventId,
            tokenId: tokenIds[i] || 0, // Use actual tokenId from blockchain
            ticketType,
            price,
            status: 'AVAILABLE',
            metadataURI: metadataURI || '',
          },
        });
        tickets.push(ticket);
      }

      res.status(201).json({
        success: true,
        data: tickets,
        message: `Successfully minted ${quantity} tickets`,
      });
    } catch (error) {
      console.error('Mint tickets error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to mint tickets',
      });
    }
  }

  /**
   * Get all tickets with optional filters
   * GET /api/v1/tickets?eventId=123&status=AVAILABLE&ticketType=VIP
   */
  static async getAllTickets(req: Request, res: Response): Promise<void> {
    try {
      const { eventId, status, ticketType } = req.query;

      const where: any = {};

      if (eventId) {
        where.eventId = eventId;
      }

      if (status) {
        where.status = status;
      }

      if (ticketType) {
        where.ticketType = ticketType;
      }

      const tickets = await prisma.ticketNFT.findMany({
        where,
        include: {
          event: {
            include: {
              organizer: {
                include: {
                  user: true,
                },
              },
            },
          },
          sales: {
            include: {
              buyer: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      res.status(200).json({
        success: true,
        data: tickets,
        count: tickets.length,
      });
    } catch (error) {
      console.error('Get all tickets error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch tickets',
      });
    }
  }

  /**
   * Get a single ticket by ID
   * GET /api/v1/tickets/:id
   */
  static async getTicketById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const ticket = await prisma.ticketNFT.findUnique({
        where: { id },
        include: {
          event: {
            include: {
              organizer: {
                include: {
                  user: true,
                },
              },
            },
          },
          sales: {
            include: {
              buyer: true,
            },
          },
          scans: {
            orderBy: {
              scannedAt: 'desc',
            },
          },
        },
      });

      if (!ticket) {
        res.status(404).json({
          success: false,
          error: 'Ticket not found',
        });
        return;
      }

      // Get on-chain ticket details
      let blockchainData;
      try {
        blockchainData = await blockchainService.getTicketDetails(ticket.tokenId);
      } catch (blockchainError) {
        console.error('Failed to fetch ticket from blockchain:', blockchainError);
        blockchainData = null;
      }

      res.status(200).json({
        success: true,
        data: {
          ...ticket,
          blockchain: blockchainData,
        },
      });
    } catch (error) {
      console.error('Get ticket by ID error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch ticket',
      });
    }
  }

  /**
   * Purchase a ticket
   * POST /api/v1/tickets/:id/purchase
   */
  static async purchaseTicket(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      const { id } = req.params;

      // Check if ticket exists and is available
      const ticket = await prisma.ticketNFT.findUnique({
        where: { id },
        include: {
          event: true,
        },
      });

      if (!ticket) {
        res.status(404).json({
          success: false,
          error: 'Ticket not found',
        });
        return;
      }

      if (ticket.status !== 'AVAILABLE') {
        res.status(400).json({
          success: false,
          error: 'Ticket is not available for purchase',
        });
        return;
      }

      // Create sale record
      const sale = await prisma.ticketSale.create({
        data: {
          ticketId: id,
          buyerId: req.user.id,
          price: ticket.price,
          purchasedAt: new Date(),
        },
        include: {
          ticket: true,
          buyer: true,
        },
      });

      // Update ticket status
      await prisma.ticketNFT.update({
        where: { id },
        data: {
          status: 'SOLD',
          currentOwnerId: req.user.id,
        },
      });

      // Update event tickets sold count
      await prisma.event.update({
        where: { id: ticket.eventId },
        data: {
          ticketsSold: { increment: 1 },
        },
      });

      // TODO: Transfer NFT on blockchain to buyer
      // This would require buyer's signature from frontend

      res.status(200).json({
        success: true,
        data: sale,
        message: 'Ticket purchased successfully',
      });
    } catch (error) {
      console.error('Purchase ticket error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to purchase ticket',
      });
    }
  }

  /**
   * Get tickets owned by the authenticated user
   * GET /api/v1/tickets/my-tickets
   */
  static async getMyTickets(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      const tickets = await prisma.ticketNFT.findMany({
        where: {
          currentOwnerId: req.user.id,
        },
        include: {
          event: {
            include: {
              organizer: {
                include: {
                  user: true,
                },
              },
            },
          },
          sales: {
            where: {
              buyerId: req.user.id,
            },
          },
          scans: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      res.status(200).json({
        success: true,
        data: tickets,
        count: tickets.length,
      });
    } catch (error) {
      console.error('Get my tickets error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch tickets',
      });
    }
  }

  /**
   * Transfer a ticket to another user
   * POST /api/v1/tickets/:id/transfer
   * Body: { toAddress }
   */
  static async transferTicket(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      const { id } = req.params;
      const { toAddress } = req.body;

      if (!toAddress) {
        res.status(400).json({
          success: false,
          error: 'Recipient address is required',
        });
        return;
      }

      // Check if ticket exists and belongs to user
      const ticket = await prisma.ticketNFT.findUnique({
        where: { id },
        include: {
          event: true,
        },
      });

      if (!ticket) {
        res.status(404).json({
          success: false,
          error: 'Ticket not found',
        });
        return;
      }

      if (ticket.currentOwnerId !== req.user.id) {
        res.status(403).json({
          success: false,
          error: 'You do not own this ticket',
        });
        return;
      }

      if (ticket.status === 'SCANNED') {
        res.status(400).json({
          success: false,
          error: 'Cannot transfer a scanned ticket',
        });
        return;
      }

      // Find recipient user
      const recipient = await prisma.user.findUnique({
        where: { walletAddress: toAddress },
      });

      if (!recipient) {
        res.status(404).json({
          success: false,
          error: 'Recipient user not found',
        });
        return;
      }

      // TODO: Transfer NFT on blockchain
      // This would require owner's signature from frontend

      // Update ticket owner
      await prisma.ticketNFT.update({
        where: { id },
        data: {
          currentOwnerId: recipient.id,
        },
      });

      res.status(200).json({
        success: true,
        message: 'Ticket transferred successfully',
      });
    } catch (error) {
      console.error('Transfer ticket error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to transfer ticket',
      });
    }
  }

  /**
   * Get tickets for a specific event
   * GET /api/v1/tickets/event/:eventId
   */
  static async getTicketsByEvent(req: Request, res: Response): Promise<void> {
    try {
      const { eventId } = req.params;

      const tickets = await prisma.ticketNFT.findMany({
        where: { eventId },
        include: {
          event: {
            include: {
              organizer: {
                include: {
                  user: true,
                },
              },
            },
          },
          sales: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      // Group tickets by status
      const available = tickets.filter((t) => t.status === 'AVAILABLE');
      const sold = tickets.filter((t) => t.status === 'SOLD');
      const scanned = tickets.filter((t) => t.status === 'SCANNED');

      res.status(200).json({
        success: true,
        data: {
          all: tickets,
          summary: {
            total: tickets.length,
            available: available.length,
            sold: sold.length,
            scanned: scanned.length,
          },
        },
      });
    } catch (error) {
      console.error('Get tickets by event error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch tickets',
      });
    }
  }
}
