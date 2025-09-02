import { Router } from 'express';
import { walletService } from '../services/wallet-service';
import { portfolioService } from '../services/portfolio-service';
import { authMiddleware } from '../middleware/auth';
import { validateRequest } from '../middleware/validation';
import { logger } from '../utils/logger';
import Joi from 'joi';

const router = Router();

// Validation schemas
const connectWalletSchema = Joi.object({
  walletType: Joi.string().valid('metamask', 'walletconnect').required(),
  address: Joi.string().required(),
  signature: Joi.string().required()
});

const transactionSchema = Joi.object({
  to: Joi.string().required(),
  value: Joi.string().optional(),
  data: Joi.string().optional(),
  gasLimit: Joi.string().optional(),
  gasPrice: Joi.string().optional()
});

// Connect wallet
router.post('/connect', validateRequest(connectWalletSchema), async (req, res) => {
  try {
    const { walletType, address, signature } = req.body;

    // Verify signature (simplified)
    // In production, verify the signature matches the expected message
    
    logger.info(`Wallet connection request: ${walletType} - ${address}`);

    res.json({
      success: true,
      message: 'Wallet connected successfully',
      address,
      walletType
    });
  } catch (error) {
    logger.error('Wallet connection failed:', error);
    res.status(400).json({
      success: false,
      error: 'Failed to connect wallet'
    });
  }
});

// Disconnect wallet
router.post('/disconnect', authMiddleware, async (req, res) => {
  try {
    await walletService.disconnect();
    
    res.json({
      success: true,
      message: 'Wallet disconnected successfully'
    });
  } catch (error) {
    logger.error('Wallet disconnection failed:', error);
    res.status(400).json({
      success: false,
      error: 'Failed to disconnect wallet'
    });
  }
});

// Get wallet balance
router.get('/balance', authMiddleware, async (req, res) => {
  try {
    const connection = walletService.getConnection();
    if (!connection) {
      return res.status(400).json({
        success: false,
        error: 'Wallet not connected'
      });
    }

    const balance = await walletService.getBalance();
    
    res.json({
      success: true,
      balance,
      address: connection.address
    });
  } catch (error) {
    logger.error('Failed to get wallet balance:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get wallet balance'
    });
  }
});

// Sign transaction
router.post('/sign-transaction', authMiddleware, validateRequest(transactionSchema), async (req, res) => {
  try {
    const transaction = req.body;
    const txHash = await walletService.signTransaction(transaction);
    
    res.json({
      success: true,
      transactionHash: txHash
    });
  } catch (error) {
    logger.error('Transaction signing failed:', error);
    res.status(400).json({
      success: false,
      error: 'Failed to sign transaction'
    });
  }
});

// Sign message
router.post('/sign-message', authMiddleware, async (req, res) => {
  try {
    const { message } = req.body;
    if (!message) {
      return res.status(400).json({
        success: false,
        error: 'Message is required'
      });
    }

    const signature = await walletService.signMessage(message);
    
    res.json({
      success: true,
      signature
    });
  } catch (error) {
    logger.error('Message signing failed:', error);
    res.status(400).json({
      success: false,
      error: 'Failed to sign message'
    });
  }
});

// Add token to wallet
router.post('/add-token', authMiddleware, async (req, res) => {
  try {
    const { tokenAddress, tokenSymbol, tokenDecimals } = req.body;
    
    if (!tokenAddress || !tokenSymbol || tokenDecimals === undefined) {
      return res.status(400).json({
        success: false,
        error: 'Token address, symbol, and decimals are required'
      });
    }

    await walletService.addToken(tokenAddress, tokenSymbol, tokenDecimals);
    
    res.json({
      success: true,
      message: 'Token added to wallet successfully'
    });
  } catch (error) {
    logger.error('Failed to add token:', error);
    res.status(400).json({
      success: false,
      error: 'Failed to add token to wallet'
    });
  }
});

export default router;