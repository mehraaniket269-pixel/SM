import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { logger } from '../utils/logger';

export interface AuthenticatedRequest extends Request {
  user: {
    id: string;
    walletAddress: string;
    email: string;
    role: string;
    kycStatus: string;
  };
}

/**
 * Middleware to authenticate users using JWT tokens
 */
export const authenticateUser = (req: Request, res: Response, next: NextFunction): void => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
        message: 'Please provide a valid Bearer token'
      });
      return;
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix

    try {
      const decoded = jwt.verify(token, config.jwt.secret) as any;
      
      // Attach user info to request
      (req as AuthenticatedRequest).user = {
        id: decoded.userId,
        walletAddress: decoded.walletAddress,
        email: decoded.email,
        role: decoded.role || 'user',
        kycStatus: decoded.kycStatus || 'PENDING'
      };

      next();
    } catch (jwtError) {
      logger.warn('Invalid JWT token:', jwtError);
      res.status(401).json({
        success: false,
        error: 'Invalid token',
        message: 'Please provide a valid authentication token'
      });
    }

  } catch (error) {
    logger.error('Authentication middleware error:', error);
    res.status(500).json({
      success: false,
      error: 'Authentication system error'
    });
  }
};

/**
 * Middleware to require KYC verification
 */
export const requireKYC = (req: Request, res: Response, next: NextFunction): void => {
  const user = (req as AuthenticatedRequest).user;
  
  if (!user) {
    res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
    return;
  }

  if (user.kycStatus !== 'VERIFIED') {
    res.status(403).json({
      success: false,
      error: 'KYC verification required',
      message: 'Please complete KYC verification to access this feature'
    });
    return;
  }

  next();
};

/**
 * Middleware to require admin role
 */
export const requireAdmin = (req: Request, res: Response, next: NextFunction): void => {
  const user = (req as AuthenticatedRequest).user;
  
  if (!user) {
    res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
    return;
  }

  if (user.role !== 'admin') {
    res.status(403).json({
      success: false,
      error: 'Admin access required'
    });
    return;
  }

  next();
};

/**
 * Generate JWT token for user
 */
export const generateToken = (user: {
  id: string;
  walletAddress: string;
  email: string;
  role?: string;
  kycStatus?: string;
}): string => {
  return jwt.sign(
    {
      userId: user.id,
      walletAddress: user.walletAddress,
      email: user.email,
      role: user.role || 'user',
      kycStatus: user.kycStatus || 'PENDING'
    },
    config.jwt.secret,
    {
      expiresIn: config.jwt.expiresIn
    }
  );
};

/**
 * Verify and decode JWT token
 */
export const verifyToken = (token: string): any => {
  try {
    return jwt.verify(token, config.jwt.secret);
  } catch (error) {
    throw new Error('Invalid token');
  }
};