import { Request, Response, NextFunction } from 'express';
import { PrivyService } from '../services/privy.service';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Extend Express Request type to include user data
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        privyUserId: string;
        walletAddress: string;
        email?: string;
        role: string;
        kycStatus: string;
      };
    }
  }
}

/**
 * Middleware to authenticate requests using Privy access token
 * Expects Authorization header with format: "Bearer <access_token>"
 */
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // Extract token from Authorization header
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        error: 'Missing or invalid authorization header',
      });
      return;
    }

    const accessToken = authHeader.substring(7); // Remove 'Bearer ' prefix

    // Verify token and get wallet address from Privy
    const { privyUserId, walletAddress } = await PrivyService.verifyAndGetWallet(accessToken);

    // Find or create user in database
    let user = await prisma.user.findUnique({
      where: { walletAddress },
    });

    if (!user) {
      // Auto-register new user
      user = await prisma.user.create({
        data: {
          walletAddress,
          privyUserId,
          role: 'FAN', // Default role
          kycStatus: 'NOT_SUBMITTED',
        },
      });
    }

    // Attach user to request object
    req.user = {
      id: user.id,
      privyUserId: user.privyUserId || privyUserId,
      walletAddress: user.walletAddress,
      email: user.email || undefined,
      role: user.role,
      kycStatus: user.kycStatus,
    };

    next();
  } catch (error) {
    console.error('Authentication error:', error);
    res.status(401).json({
      success: false,
      error: error instanceof Error ? error.message : 'Authentication failed',
    });
  }
};

/**
 * Middleware to check if user has specific role(s)
 * Must be used after authenticate middleware
 */
export const requireRole = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        error: `Access denied. Required role: ${roles.join(' or ')}`,
      });
      return;
    }

    next();
  };
};

/**
 * Middleware to check if user has completed KYC
 * Must be used after authenticate middleware
 */
export const requireKYC = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      error: 'Authentication required',
    });
    return;
  }

  if (req.user.kycStatus !== 'APPROVED') {
    res.status(403).json({
      success: false,
      error: 'KYC verification required',
      kycStatus: req.user.kycStatus,
    });
    return;
  }

  next();
};

/**
 * Optional authentication - doesn't fail if no token provided
 * Useful for public endpoints that want to know if user is logged in
 */
export const optionalAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next();
      return;
    }

    const accessToken = authHeader.substring(7);

    const { privyUserId, walletAddress } = await PrivyService.verifyAndGetWallet(accessToken);

    const user = await prisma.user.findUnique({
      where: { walletAddress },
    });

    if (user) {
      req.user = {
        id: user.id,
        privyUserId: user.privyUserId || privyUserId,
        walletAddress: user.walletAddress,
        email: user.email || undefined,
        role: user.role,
        kycStatus: user.kycStatus,
      };
    }

    next();
  } catch (error) {
    // Don't fail on optional auth, just continue without user
    next();
  }
};
