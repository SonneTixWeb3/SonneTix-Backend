import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import blockchainService from '../services/blockchain.service';

const prisma = new PrismaClient();

export class ScannerController {
  /**
   * Scan a ticket at the gate
   * POST /api/v1/scan/ticket
   * Body: { ticketId, eventId, attendanceMetadataURI }
   */
  static async scanTicket(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      const { ticketId, eventId, attendanceMetadataURI } = req.body;

      // Validation
      if (!ticketId || !eventId) {
        res.status(400).json({
          success: false,
          error: 'Missing required fields: ticketId, eventId',
        });
        return;
      }

      // Check if ticket exists
      const ticket = await prisma.ticketNFT.findUnique({
        where: { id: ticketId },
        include: {
          event: {
            include: {
              organizer: true,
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

      // Verify ticket belongs to the event
      if (ticket.eventId !== eventId) {
        res.status(400).json({
          success: false,
          error: 'Ticket does not belong to this event',
        });
        return;
      }

      // Check if ticket has already been scanned
      if (ticket.status === 'SCANNED') {
        res.status(400).json({
          success: false,
          error: 'Ticket has already been scanned',
        });
        return;
      }

      // Check if ticket is valid (sold or owned)
      if (ticket.status !== 'SOLD') {
        res.status(400).json({
          success: false,
          error: 'Ticket is not valid for scanning',
        });
        return;
      }

      // Verify ticket ownership on blockchain
      let isValid = false;
      try {
        isValid = await blockchainService.isTicketValid(ticket.tokenId);
      } catch (blockchainError) {
        console.error('Failed to verify ticket on blockchain:', blockchainError);
        // Continue with database validation
      }

      if (!isValid) {
        res.status(400).json({
          success: false,
          error: 'Ticket validation failed on blockchain',
        });
        return;
      }

      // Scan ticket on blockchain and mint attendance NFT
      let attendanceTokenId = 0;
      try {
        attendanceTokenId = await blockchainService.scanTicket(
          ticket.tokenId,
          attendanceMetadataURI || ''
        );
      } catch (blockchainError) {
        console.error('Failed to scan ticket on blockchain:', blockchainError);
        res.status(500).json({
          success: false,
          error: 'Failed to scan ticket on blockchain',
        });
        return;
      }

      // Create scan record
      const scan = await prisma.ticketScan.create({
        data: {
          ticketId,
          eventId,
          scannedBy: req.user.id,
          scannedAt: new Date(),
        },
        include: {
          ticket: true,
          event: true,
          scanner: true,
        },
      });

      // Update ticket status
      await prisma.ticketNFT.update({
        where: { id: ticketId },
        data: {
          status: 'SCANNED',
        },
      });

      // Create attendance NFT record
      const attendanceNFT = await prisma.attendanceNFT.create({
        data: {
          eventId,
          ticketId,
          userId: ticket.currentOwnerId || '',
          tokenId: attendanceTokenId,
          metadataURI: attendanceMetadataURI || '',
          issuedAt: new Date(),
        },
      });

      res.status(200).json({
        success: true,
        data: {
          scan,
          attendanceNFT,
        },
        message: 'Ticket scanned successfully',
      });
    } catch (error) {
      console.error('Scan ticket error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to scan ticket',
      });
    }
  }

  /**
   * Get scan history for an event
   * GET /api/v1/scan/event/:eventId
   */
  static async getEventScans(req: Request, res: Response): Promise<void> {
    try {
      const { eventId } = req.params;

      // Check if event exists
      const event = await prisma.event.findUnique({
        where: { id: eventId },
      });

      if (!event) {
        res.status(404).json({
          success: false,
          error: 'Event not found',
        });
        return;
      }

      const scans = await prisma.ticketScan.findMany({
        where: { eventId },
        include: {
          ticket: true,
          scanner: true,
        },
        orderBy: {
          scannedAt: 'desc',
        },
      });

      const totalScanned = scans.length;
      const totalTickets = event.totalTickets;
      const scanRate = totalTickets > 0 ? (totalScanned / totalTickets) * 100 : 0;

      res.status(200).json({
        success: true,
        data: {
          scans,
          statistics: {
            totalScanned,
            totalTickets,
            scanRate: scanRate.toFixed(2),
          },
        },
      });
    } catch (error) {
      console.error('Get event scans error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch scan history',
      });
    }
  }

  /**
   * Get scan history for a specific ticket
   * GET /api/v1/scan/ticket/:ticketId
   */
  static async getTicketScans(req: Request, res: Response): Promise<void> {
    try {
      const { ticketId } = req.params;

      // Check if ticket exists
      const ticket = await prisma.ticketNFT.findUnique({
        where: { id: ticketId },
      });

      if (!ticket) {
        res.status(404).json({
          success: false,
          error: 'Ticket not found',
        });
        return;
      }

      const scans = await prisma.ticketScan.findMany({
        where: { ticketId },
        include: {
          event: true,
          scanner: true,
        },
        orderBy: {
          scannedAt: 'desc',
        },
      });

      res.status(200).json({
        success: true,
        data: scans,
        count: scans.length,
      });
    } catch (error) {
      console.error('Get ticket scans error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch scan history',
      });
    }
  }

  /**
   * Get attendance NFTs for a user
   * GET /api/v1/scan/attendance/my-nfts
   */
  static async getMyAttendanceNFTs(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      const attendanceNFTs = await prisma.attendanceNFT.findMany({
        where: {
          userId: req.user.id,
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
          user: true,
        },
        orderBy: {
          issuedAt: 'desc',
        },
      });

      res.status(200).json({
        success: true,
        data: attendanceNFTs,
        count: attendanceNFTs.length,
      });
    } catch (error) {
      console.error('Get my attendance NFTs error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch attendance NFTs',
      });
    }
  }

  /**
   * Get attendance NFTs for a specific event
   * GET /api/v1/scan/attendance/event/:eventId
   */
  static async getEventAttendanceNFTs(req: Request, res: Response): Promise<void> {
    try {
      const { eventId } = req.params;

      // Check if event exists
      const event = await prisma.event.findUnique({
        where: { id: eventId },
      });

      if (!event) {
        res.status(404).json({
          success: false,
          error: 'Event not found',
        });
        return;
      }

      const attendanceNFTs = await prisma.attendanceNFT.findMany({
        where: { eventId },
        include: {
          user: true,
          event: true,
        },
        orderBy: {
          issuedAt: 'desc',
        },
      });

      res.status(200).json({
        success: true,
        data: attendanceNFTs,
        count: attendanceNFTs.length,
      });
    } catch (error) {
      console.error('Get event attendance NFTs error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch attendance NFTs',
      });
    }
  }

  /**
   * Verify a ticket without scanning it
   * POST /api/v1/scan/verify
   * Body: { ticketId }
   */
  static async verifyTicket(req: Request, res: Response): Promise<void> {
    try {
      const { ticketId } = req.body;

      if (!ticketId) {
        res.status(400).json({
          success: false,
          error: 'Ticket ID is required',
        });
        return;
      }

      // Check if ticket exists
      const ticket = await prisma.ticketNFT.findUnique({
        where: { id: ticketId },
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

      // Verify ticket on blockchain
      let isValid = false;
      let blockchainData = null;
      try {
        isValid = await blockchainService.isTicketValid(ticket.tokenId);
        blockchainData = await blockchainService.getTicketDetails(ticket.tokenId);
      } catch (blockchainError) {
        console.error('Failed to verify ticket on blockchain:', blockchainError);
      }

      res.status(200).json({
        success: true,
        data: {
          ticket,
          isValid,
          blockchain: blockchainData,
          canScan: ticket.status === 'SOLD' && isValid,
        },
      });
    } catch (error) {
      console.error('Verify ticket error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to verify ticket',
      });
    }
  }
}
