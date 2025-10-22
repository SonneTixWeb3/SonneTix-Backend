import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export class InvestmentsController {
  /**
   * Get all investments with optional filters
   * GET /api/v1/investments?vaultId=123&status=FUNDED&investorId=456
   */
  static async getAllInvestments(req: Request, res: Response): Promise<void> {
    try {
      const { vaultId, status, investorId } = req.query;

      const where: any = {};

      if (vaultId) {
        where.vaultId = vaultId;
      }

      if (status) {
        where.status = status;
      }

      if (investorId) {
        where.investorId = investorId;
      }

      const investments = await prisma.investment.findMany({
        where,
        include: {
          investor: true,
          vault: {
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
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      res.status(200).json({
        success: true,
        data: investments,
        count: investments.length,
      });
    } catch (error) {
      console.error('Get all investments error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch investments',
      });
    }
  }

  /**
   * Get a single investment by ID
   * GET /api/v1/investments/:id
   */
  static async getInvestmentById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;

      const investment = await prisma.investment.findUnique({
        where: { id },
        include: {
          investor: true,
          vault: {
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
            },
          },
        },
      });

      if (!investment) {
        res.status(404).json({
          success: false,
          error: 'Investment not found',
        });
        return;
      }

      // Calculate expected returns
      const expectedReturn = Number(investment.amount) * (1 + Number(investment.vault.yieldRate) / 100);
      const roi = Number(investment.vault.yieldRate);

      res.status(200).json({
        success: true,
        data: {
          ...investment,
          expectedReturn,
          roi,
        },
      });
    } catch (error) {
      console.error('Get investment by ID error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch investment',
      });
    }
  }

  /**
   * Get investments made by the authenticated user
   * GET /api/v1/investments/my-investments
   */
  static async getMyInvestments(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      const investments = await prisma.investment.findMany({
        where: {
          investorId: req.user.id,
        },
        include: {
          vault: {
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
            },
          },
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      // Calculate portfolio statistics
      const totalInvested = investments.reduce((sum, inv) => sum + Number(inv.amount), 0);
      const totalExpectedReturn = investments.reduce(
        (sum, inv) => sum + Number(inv.amount) * (1 + Number(inv.vault.yieldRate) / 100),
        0
      );
      const pendingInvestments = investments.filter((inv) => inv.status === 'PENDING');
      const fundedInvestments = investments.filter((inv) => inv.status === 'FUNDED');
      const paidInvestments = investments.filter((inv) => inv.status === 'PAID');

      res.status(200).json({
        success: true,
        data: {
          investments,
          statistics: {
            totalInvested,
            totalExpectedReturn,
            totalProfit: totalExpectedReturn - totalInvested,
            averageROI:
              investments.length > 0
                ? investments.reduce((sum, inv) => sum + Number(inv.vault.yieldRate), 0) /
                  investments.length
                : 0,
            pendingCount: pendingInvestments.length,
            fundedCount: fundedInvestments.length,
            paidCount: paidInvestments.length,
          },
        },
      });
    } catch (error) {
      console.error('Get my investments error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch investments',
      });
    }
  }

  /**
   * Get investments for a specific vault
   * GET /api/v1/investments/vault/:vaultId
   */
  static async getInvestmentsByVault(req: Request, res: Response): Promise<void> {
    try {
      const { vaultId } = req.params;

      // Check if vault exists
      const vault = await prisma.vault.findUnique({
        where: { id: vaultId },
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

      const investments = await prisma.investment.findMany({
        where: { vaultId },
        include: {
          investor: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
      });

      const totalInvested = investments.reduce((sum, inv) => sum + Number(inv.amount), 0);
      const fundingProgress = (totalInvested / Number(vault.loanAmount)) * 100;

      res.status(200).json({
        success: true,
        data: {
          vault,
          investments,
          statistics: {
            totalInvested,
            loanAmount: vault.loanAmount,
            fundingProgress: fundingProgress.toFixed(2),
            investorCount: investments.length,
          },
        },
      });
    } catch (error) {
      console.error('Get investments by vault error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch investments',
      });
    }
  }

  /**
   * Cancel an investment (only PENDING investments)
   * POST /api/v1/investments/:id/cancel
   */
  static async cancelInvestment(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      const { id } = req.params;

      // Check if investment exists
      const investment = await prisma.investment.findUnique({
        where: { id },
        include: {
          vault: true,
        },
      });

      if (!investment) {
        res.status(404).json({
          success: false,
          error: 'Investment not found',
        });
        return;
      }

      if (investment.investorId !== req.user.id) {
        res.status(403).json({
          success: false,
          error: 'You do not have permission to cancel this investment',
        });
        return;
      }

      if (investment.status !== 'PENDING') {
        res.status(400).json({
          success: false,
          error: 'Only pending investments can be cancelled',
        });
        return;
      }

      // Update investment status
      const updatedInvestment = await prisma.investment.update({
        where: { id },
        data: {
          status: 'CANCELLED',
        },
        include: {
          vault: {
            include: {
              event: true,
            },
          },
        },
      });

      res.status(200).json({
        success: true,
        data: updatedInvestment,
        message: 'Investment cancelled successfully',
      });
    } catch (error) {
      console.error('Cancel investment error:', error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to cancel investment',
      });
    }
  }

  /**
   * Get investment portfolio summary for the authenticated user
   * GET /api/v1/investments/portfolio/summary
   */
  static async getPortfolioSummary(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      const investments = await prisma.investment.findMany({
        where: {
          investorId: req.user.id,
        },
        include: {
          vault: {
            include: {
              event: true,
            },
          },
        },
      });

      // Calculate portfolio metrics
      const totalInvested = investments.reduce((sum, inv) => sum + Number(inv.amount), 0);
      const activeInvestments = investments.filter(
        (inv) => inv.status === 'FUNDED' && inv.vault.status === 'ACTIVE'
      );
      const completedInvestments = investments.filter(
        (inv) => inv.status === 'PAID' && inv.vault.status === 'SETTLED'
      );
      const pendingInvestments = investments.filter((inv) => inv.status === 'PENDING');

      const totalActiveAmount = activeInvestments.reduce((sum, inv) => sum + Number(inv.amount), 0);
      const totalCompletedAmount = completedInvestments.reduce(
        (sum, inv) => sum + Number(inv.amount),
        0
      );
      const totalPendingAmount = pendingInvestments.reduce((sum, inv) => sum + Number(inv.amount), 0);

      const expectedReturns = investments.reduce(
        (sum, inv) => sum + Number(inv.amount) * (1 + Number(inv.vault.yieldRate) / 100),
        0
      );
      const expectedProfit = expectedReturns - totalInvested;

      // Group investments by status
      const byStatus = {
        PENDING: pendingInvestments.length,
        FUNDED: activeInvestments.length,
        PAID: completedInvestments.length,
        CANCELLED: investments.filter((inv) => inv.status === 'CANCELLED').length,
      };

      res.status(200).json({
        success: true,
        data: {
          totalInvestments: investments.length,
          totalInvested,
          totalActiveAmount,
          totalCompletedAmount,
          totalPendingAmount,
          expectedReturns,
          expectedProfit,
          averageROI:
            investments.length > 0
              ? investments.reduce((sum, inv) => sum + Number(inv.vault.yieldRate), 0) /
                investments.length
              : 0,
          byStatus,
          recentInvestments: investments.slice(0, 5).map((inv) => ({
            id: inv.id,
            amount: inv.amount,
            status: inv.status,
            eventName: inv.vault.event.name,
            yieldRate: inv.vault.yieldRate,
            createdAt: inv.createdAt,
          })),
        },
      });
    } catch (error) {
      console.error('Get portfolio summary error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch portfolio summary',
      });
    }
  }
}
