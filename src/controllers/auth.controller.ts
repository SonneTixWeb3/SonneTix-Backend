import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { PrivyService } from '../services/privy.service';

const prisma = new PrismaClient();

export class AuthController {
  /**
   * Authenticate user with Privy token and return user profile
   * This endpoint verifies the Privy token and creates/updates user in database
   *
   * POST /api/v1/auth/login
   * Body: { accessToken: string }
   */
  static async login(req: Request, res: Response): Promise<void> {
    try {
      const { accessToken } = req.body;

      if (!accessToken) {
        res.status(400).json({
          success: false,
          error: 'Access token is required',
        });
        return;
      }

      // Verify token and get user data from Privy
      const { privyUserId, walletAddress } = await PrivyService.verifyAndGetWallet(accessToken);

      // Get additional user data from Privy
      const privyUserData = await PrivyService.getUser(privyUserId);

      // Find or create user in database
      let user = await prisma.user.findUnique({
        where: { walletAddress },
        include: {
          organizer: true,
        },
      });

      const email = privyUserData.emails.length > 0 ? privyUserData.emails[0].email : null;

      if (!user) {
        // Create new user
        user = await prisma.user.create({
          data: {
            walletAddress,
            privyUserId,
            email: email || undefined,
            role: 'FAN',
            kycStatus: 'NOT_SUBMITTED',
          },
          include: {
            organizer: true,
          },
        });
      } else if (!user.privyUserId) {
        // Update existing user with Privy ID if missing
        user = await prisma.user.update({
          where: { id: user.id },
          data: {
            privyUserId,
            email: email || user.email,
          },
          include: {
            organizer: true,
          },
        });
      }

      res.status(200).json({
        success: true,
        data: {
          user: {
            id: user.id,
            walletAddress: user.walletAddress,
            email: user.email,
            role: user.role,
            kycStatus: user.kycStatus,
            isActive: user.isActive,
            createdAt: user.createdAt,
            organizer: user.organizer,
          },
          privyUser: {
            userId: privyUserId,
            wallets: privyUserData.wallets,
            emails: privyUserData.emails,
          },
        },
      });
    } catch (error) {
      console.error('Login error:', error);
      res.status(401).json({
        success: false,
        error: error instanceof Error ? error.message : 'Authentication failed',
      });
    }
  }

  /**
   * Get current user profile (requires authentication)
   *
   * GET /api/v1/auth/me
   * Headers: Authorization: Bearer <privy_access_token>
   */
  static async me(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      // Fetch full user data from database
      const user = await prisma.user.findUnique({
        where: { id: req.user.id },
        include: {
          organizer: true,
          investments: {
            include: {
              vault: {
                include: {
                  event: true,
                },
              },
            },
          },
          ticketSales: {
            include: {
              ticket: {
                include: {
                  event: true,
                },
              },
            },
          },
        },
      });

      if (!user) {
        res.status(404).json({
          success: false,
          error: 'User not found',
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: {
          id: user.id,
          walletAddress: user.walletAddress,
          email: user.email,
          role: user.role,
          kycStatus: user.kycStatus,
          isActive: user.isActive,
          createdAt: user.createdAt,
          organizer: user.organizer,
          investments: user.investments,
          tickets: user.ticketSales,
        },
      });
    } catch (error) {
      console.error('Get user profile error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get user profile',
      });
    }
  }

  /**
   * Update user profile
   *
   * PUT /api/v1/auth/profile
   * Headers: Authorization: Bearer <privy_access_token>
   * Body: { email?: string, role?: string }
   */
  static async updateProfile(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      const { email } = req.body;

      const updatedUser = await prisma.user.update({
        where: { id: req.user.id },
        data: {
          email: email || undefined,
        },
        include: {
          organizer: true,
        },
      });

      res.status(200).json({
        success: true,
        data: {
          id: updatedUser.id,
          walletAddress: updatedUser.walletAddress,
          email: updatedUser.email,
          role: updatedUser.role,
          kycStatus: updatedUser.kycStatus,
          isActive: updatedUser.isActive,
          organizer: updatedUser.organizer,
        },
      });
    } catch (error) {
      console.error('Update profile error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update profile',
      });
    }
  }

  /**
   * Request to become an organizer
   *
   * POST /api/v1/auth/become-organizer
   * Headers: Authorization: Bearer <privy_access_token>
   * Body: { companyName?: string }
   */
  static async becomeOrganizer(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Not authenticated',
        });
        return;
      }

      if (req.user.role === 'ORGANIZER') {
        res.status(400).json({
          success: false,
          error: 'User is already an organizer',
        });
        return;
      }

      const { companyName } = req.body;

      // Update user role to ORGANIZER
      const updatedUser = await prisma.user.update({
        where: { id: req.user.id },
        data: {
          role: 'ORGANIZER',
          organizer: {
            create: {
              companyName: companyName || undefined,
            },
          },
        },
        include: {
          organizer: true,
        },
      });

      res.status(200).json({
        success: true,
        data: {
          id: updatedUser.id,
          walletAddress: updatedUser.walletAddress,
          email: updatedUser.email,
          role: updatedUser.role,
          kycStatus: updatedUser.kycStatus,
          organizer: updatedUser.organizer,
        },
      });
    } catch (error) {
      console.error('Become organizer error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to create organizer profile',
      });
    }
  }

  /**
   * Logout (client-side should clear Privy session)
   * This endpoint is mainly for logging purposes
   *
   * POST /api/v1/auth/logout
   * Headers: Authorization: Bearer <privy_access_token>
   */
  static async logout(_req: Request, res: Response): Promise<void> {
    res.status(200).json({
      success: true,
      message: 'Logged out successfully. Clear your Privy session on the client.',
    });
  }
}
