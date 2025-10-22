import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import blockchainService from '../services/blockchain.service';

const prisma = new PrismaClient();

export class VaultsController {
  /**
   * Create a new vault for an event
   * POST /api/v1/vaults
   * Body: { eventId, loanAmount, yieldRate, fundingDurationDays }
   */
  static async createVault(req: Request, res: Response): Promise<void> {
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
          error: 'Only organizers can create vaults',
        });
        return;
      }

      const { eventId, loanAmount, yieldRate, fundingDurationDays } = req.body;

      // Validation
      if (!eventId || !loanAmount || !yieldRate || !fundingDurationDays) {
        res.status(400).json({
          success: false,
          error: 'Missing required fields: eventId, loanAmount, yieldRate, fundingDurationDays',
        });
        return;
      }

      // Check if event exists and belongs to the organizer
      const event = await prisma.event.findUnique({
        where: { id: eventId },
        include: {
          organizer: true,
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

      if (event.organizer.userId !== req.user.id) {
        res.status(403).json({
          success: false,
          error: 'You do not have permission to create a vault for this event',
        });
        return;
      }

      if (event.vault) {
        res.status(400).json({
          success: false,
          error: 'Vault already exists for this event',
        });
        return;
      }

      // Create vault in database
      const vault = await prisma.vault.create({
        data: {
          eventId,
          loanAmount,
          yieldRate,
          fundingDurationDays,
          totalFunded: 0,
          debtRemaining: loanAmount,
          status: 'FUNDING',
          investorCount: 0,
          fundingDeadline: new Date(Date.now() + fundingDurationDays * 24 * 60 * 60 * 1000),
        },
        include: {
          event: true,
        },
      });

      // Create vault on blockchain
      try {
        const txHash = await blockchainService.createVault(
          vault.id,
          eventId,
          req.user.walletAddress,
          loanAmount,
          yieldRate,
          event.totalTickets,
          fundingDurationDays
        );

        // Log transaction
        await prisma.transactionLog.create({
          data: {
            txHash,
            txType: 'VAULT_CREATION',
            status: 'CONFIRMED',
            fromAddress: req.user.walletAddress,
            toAddress: vault.id,
            amount: loanAmount.toString(),
          },
        });
      } catch (blockchainError) {
        console.error('Blockchain vault creation error:', blockchainError);
        // Rollback database vault creation
        await prisma.vault.delete({ where: { id: vault.id } });

        res.status(500).json({
          success: false,
          error: 'Failed to create vault on blockchain',
        });
        return;
      }

      res.status(201).json({
        success: true,
        data: vault,
      });
    } catch (error) {
      console.error('Create vault error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create vault',
      });
    }
  }

  /**
   * Get all vaults with optional filters
   * GET /api/v1/vaults?status=FUNDING&eventId=123
   */
  static async getAllVaults(req: Request, res: Response): Promise<void> {
    try {
      const { status, eventId } = req.query;

      const where: any = {};

      if (status) {
        where.status = status;
      }

      if (eventId) {
        where.eventId = eventId;
      }

      const vaults = await prisma.vault.findMany({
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
          investments: {
            include: {
              investor: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      res.status(200).json({
        success: true,
        data: vaults,
        count: vaults.length,
      });
    } catch (error) {
      console.error('Get all vaults error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch vaults',
      });
    }
  }

  /**
   * Get a single vault by ID
   * GET /api/v1/vaults/:id
   */
  static async getVaultById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const vault = await prisma.vault.findUnique({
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
          investments: {
            include: {
              investor: true,
            },
            orderBy: {
              createdAt: 'desc',
            },
          },
        },
      });

      if (!vault) {
        res.status(404).json({
          success: false,
          error: 'Vault not found',
        });
        return;
      }

      // Get on-chain vault details
      let blockchainData;
      try {
        blockchainData = await blockchainService.getVaultDetails(id);
      } catch (blockchainError) {
        console.error('Failed to fetch vault from blockchain:', blockchainError);
        blockchainData = null;
      }

      res.status(200).json({
        success: true,
        data: {
          ...vault,
          blockchain: blockchainData,
        },
      });
    } catch (error) {
      console.error('Get vault by ID error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch vault',
      });
    }
  }

  /**
   * Fund a vault (investor invests in vault)
   * POST /api/v1/vaults/:id/fund
   * Body: { amount }
   */
  static async fundVault(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      const { id } = req.params;
      const { amount } = req.body;

      if (!amount || amount <= 0) {
        res.status(400).json({
          success: false,
          error: 'Invalid amount',
        });
        return;
      }

      // Check if vault exists
      const vault = await prisma.vault.findUnique({
        where: { id },
        include: {
          event: true,
        },
      });

      if (!vault) {
        res.status(404).json({
          success: false,
          error: 'Vault not found',
        });
        return;
      }

      if (vault.status !== 'FUNDING') {
        res.status(400).json({
          success: false,
          error: 'Vault is not accepting investments',
        });
        return;
      }

      // Check if funding deadline has passed
      if (new Date() > vault.fundingDeadline) {
        res.status(400).json({
          success: false,
          error: 'Funding deadline has passed',
        });
        return;
      }

      // Check if amount exceeds remaining loan amount
      const remainingAmount = Number(vault.loanAmount) - Number(vault.totalFunded);
      if (amount > remainingAmount) {
        res.status(400).json({
          success: false,
          error: `Amount exceeds remaining loan amount. Remaining: ${remainingAmount}`,
        });
        return;
      }

      // Create investment record
      const expectedReturn = amount * (1 + Number(vault.yieldRate) / 100);
      const investment = await prisma.investment.create({
        data: {
          vaultId: id,
          investorId: req.user.id,
          amount,
          expectedReturn,
          status: 'PENDING',
        },
      });

      // Fund vault on blockchain (investor needs to approve USDC first)
      try {
        // Note: In production, the investor should call fundVault from frontend
        // This is a simplified version where platform funds on behalf of investor

        // For now, we'll just update the database and assume blockchain tx will follow
        const updatedInvestment = await prisma.investment.update({
          where: { id: investment.id },
          data: { status: 'FUNDED' },
        });

        // Update vault funding
        const isFullyFunded = Number(vault.totalFunded) + amount >= Number(vault.loanAmount);
        const newTotalFunded = Number(vault.totalFunded) + amount;
        const newDebtRemaining = Number(vault.debtRemaining) + amount * (1 + Number(vault.yieldRate) / 100);

        await prisma.vault.update({
          where: { id },
          data: {
            totalFunded: newTotalFunded,
            debtRemaining: newDebtRemaining,
            investorCount: vault.investorCount + 1,
            status: isFullyFunded ? 'ACTIVE' : 'FUNDING',
          },
        });

        res.status(200).json({
          success: true,
          data: updatedInvestment,
          message: isFullyFunded ? 'Vault is now fully funded and active' : 'Investment successful',
        });
      } catch (error) {
        // Rollback investment
        await prisma.investment.update({
          where: { id: investment.id },
          data: { status: 'CANCELLED' },
        });

        throw error;
      }
    } catch (error) {
      console.error('Fund vault error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fund vault',
      });
    }
  }

  /**
   * Settle a vault (after event completion)
   * POST /api/v1/vaults/:id/settle
   * Body: { totalRevenue }
   */
  static async settleVault(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      if (req.user.role !== 'ORGANIZER' && req.user.role !== 'ADMIN') {
        res.status(403).json({
          success: false,
          error: 'Only organizers or admins can settle vaults',
        });
        return;
      }

      const { id } = req.params;
      const { totalRevenue } = req.body;

      // Check if vault exists
      const vault = await prisma.vault.findUnique({
        where: { id },
        include: {
          event: {
            include: {
              organizer: true,
            },
          },
        },
      });

      if (!vault) {
        res.status(404).json({
          success: false,
          error: 'Vault not found',
        });
        return;
      }

      if (vault.event.organizer.userId !== req.user.id && req.user.role !== 'ADMIN') {
        res.status(403).json({
          success: false,
          error: 'You do not have permission to settle this vault',
        });
        return;
      }

      if (vault.status !== 'ACTIVE') {
        res.status(400).json({
          success: false,
          error: 'Vault is not active',
        });
        return;
      }

      // Update vault status
      const updatedVault = await prisma.vault.update({
        where: { id },
        data: {
          status: totalRevenue >= Number(vault.debtRemaining) ? 'SETTLED' : 'DEFAULTED',
          debtRemaining: Math.max(0, Number(vault.debtRemaining) - totalRevenue),
        },
        include: {
          event: true,
          investments: true,
        },
      });

      // Update all investments to PAID status
      await prisma.investment.updateMany({
        where: { vaultId: id },
        data: { status: 'PAID' },
      });

      res.status(200).json({
        success: true,
        data: updatedVault,
      });
    } catch (error) {
      console.error('Settle vault error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to settle vault',
      });
    }
  }

  /**
   * Get vaults for events created by the authenticated organizer
   * GET /api/v1/vaults/my-vaults
   */
  static async getMyVaults(req: Request, res: Response): Promise<void> {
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

      const vaults = await prisma.vault.findMany({
        where: {
          event: {
            organizerId: organizer.id,
          },
        },
        include: {
          event: true,
          investments: {
            include: {
              investor: true,
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      res.status(200).json({
        success: true,
        data: vaults,
        count: vaults.length,
      });
    } catch (error) {
      console.error('Get my vaults error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch vaults',
      });
    }
  }
}
