import express from 'express';
import { TradingEngine } from '../services/trading-engine';
import { RiskManagementService } from '../services/risk-management';
import { logger } from '../utils/logger';
import { authenticateUser } from '../middleware/auth';
import { validateRequest } from '../middleware/validation';
import Joi from 'joi';

const router = express.Router();
const tradingEngine = new TradingEngine();
const riskManager = new RiskManagementService();

// Validation schemas
const placeOrderSchema = Joi.object({
  bondId: Joi.string().required(),
  type: Joi.string().valid('BUY', 'SELL').required(),
  orderType: Joi.string().valid('MARKET', 'LIMIT', 'STOP').required(),
  quantity: Joi.number().positive().required(),
  price: Joi.number().positive().when('orderType', {
    is: 'LIMIT',
    then: Joi.required(),
    otherwise: Joi.optional()
  }),
  stopPrice: Joi.number().positive().when('orderType', {
    is: 'STOP',
    then: Joi.required(),
    otherwise: Joi.optional()
  }),
  expiresAt: Joi.date().optional()
});

const ammTradeSchema = Joi.object({
  bondId: Joi.string().required(),
  type: Joi.string().valid('BUY', 'SELL').required(),
  quantity: Joi.number().positive().required(),
  maxSlippage: Joi.number().min(0).max(1).required()
});

/**
 * Place a new order
 */
router.post('/orders', authenticateUser, validateRequest(placeOrderSchema), async (req, res) => {
  try {
    const userId = req.user.id;
    const orderRequest = {
      userId,
      ...req.body
    };

    logger.info(`Placing order for user ${userId}:`, orderRequest);

    const result = await tradingEngine.placeOrder(orderRequest);

    res.json({
      success: result.status !== 'CANCELLED',
      data: result
    });

  } catch (error) {
    logger.error('Order placement failed:', error);
    res.status(500).json({
      success: false,
      error: 'Order placement failed',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * Cancel an order
 */
router.delete('/orders/:orderId', authenticateUser, async (req, res) => {
  try {
    const { orderId } = req.params;
    const userId = req.user.id;

    const success = await tradingEngine.cancelOrder(orderId, userId);

    if (success) {
      res.json({
        success: true,
        message: 'Order cancelled successfully'
      });
    } else {
      res.status(404).json({
        success: false,
        error: 'Order not found or cannot be cancelled'
      });
    }

  } catch (error) {
    logger.error('Order cancellation failed:', error);
    res.status(500).json({
      success: false,
      error: 'Order cancellation failed'
    });
  }
});

/**
 * Get order book for a bond
 */
router.get('/order-book/:bondId', async (req, res) => {
  try {
    const { bondId } = req.params;
    const orderBook = await tradingEngine.getOrderBook(bondId);

    res.json({
      success: true,
      data: orderBook
    });

  } catch (error) {
    logger.error('Failed to get order book:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get order book'
    });
  }
});

/**
 * Get user portfolio
 */
router.get('/portfolio', authenticateUser, async (req, res) => {
  try {
    const userId = req.user.id;
    const portfolio = await tradingEngine.getPortfolio(userId);

    res.json({
      success: true,
      data: portfolio
    });

  } catch (error) {
    logger.error('Failed to get portfolio:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get portfolio'
    });
  }
});

/**
 * Execute AMM trade
 */
router.post('/amm-trade', authenticateUser, validateRequest(ammTradeSchema), async (req, res) => {
  try {
    const userId = req.user.id;
    const tradeRequest = {
      userId,
      ...req.body
    };

    const result = await tradingEngine.executeAMMTrade(tradeRequest);

    res.json({
      success: result.success,
      data: result
    });

  } catch (error) {
    logger.error('AMM trade failed:', error);
    res.status(500).json({
      success: false,
      error: 'AMM trade failed'
    });
  }
});

/**
 * Get risk metrics for user portfolio
 */
router.get('/risk-metrics', authenticateUser, async (req, res) => {
  try {
    const userId = req.user.id;
    const portfolio = await tradingEngine.getPortfolio(userId);
    const riskMetrics = await riskManager.calculateRiskMetrics(portfolio);

    res.json({
      success: true,
      data: riskMetrics
    });

  } catch (error) {
    logger.error('Failed to get risk metrics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get risk metrics'
    });
  }
});

/**
 * Get counterparty risk assessment
 */
router.get('/counterparty-risk/:userId', authenticateUser, async (req, res) => {
  try {
    const { userId } = req.params;
    
    // Only allow admins or the user themselves to check counterparty risk
    if (req.user.id !== userId && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Unauthorized'
      });
    }

    const riskAssessment = await riskManager.assessCounterpartyRisk(userId);

    res.json({
      success: true,
      data: riskAssessment
    });

  } catch (error) {
    logger.error('Counterparty risk assessment failed:', error);
    res.status(500).json({
      success: false,
      error: 'Risk assessment failed'
    });
  }
});

/**
 * Monitor impermanent loss for AMM pool
 */
router.get('/impermanent-loss/:poolId', authenticateUser, async (req, res) => {
  try {
    const { poolId } = req.params;
    const lossMetrics = await riskManager.monitorImpermanentLoss(poolId);

    res.json({
      success: true,
      data: lossMetrics
    });

  } catch (error) {
    logger.error('Impermanent loss monitoring failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to monitor impermanent loss'
    });
  }
});

/**
 * Get trading statistics
 */
router.get('/stats', authenticateUser, async (req, res) => {
  try {
    const userId = req.user.id;
    const portfolio = await tradingEngine.getPortfolio(userId);

    // Calculate basic trading statistics
    const stats = {
      totalPortfolioValue: portfolio.totalValue,
      totalBondHoldings: portfolio.bondHoldings.length,
      totalUnrealizedPnL: portfolio.bondHoldings.reduce((sum, holding) => sum + holding.unrealizedPnL, 0),
      cashBalance: portfolio.cashBalance,
      pendingOrders: portfolio.pendingOrders.length,
      largestPosition: portfolio.bondHoldings.length > 0 
        ? Math.max(...portfolio.bondHoldings.map(h => h.currentValue))
        : 0,
      portfolioDiversification: portfolio.bondHoldings.length > 0
        ? 1 - (Math.max(...portfolio.bondHoldings.map(h => h.currentValue)) / portfolio.totalValue)
        : 0
    };

    res.json({
      success: true,
      data: stats
    });

  } catch (error) {
    logger.error('Failed to get trading statistics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get trading statistics'
    });
  }
});

/**
 * Get market data for a bond
 */
router.get('/market-data/:bondId', async (req, res) => {
  try {
    const { bondId } = req.params;
    
    // This would typically fetch from external market data providers
    // For now, return mock data
    const marketData = {
      bondId,
      currentPrice: 100 + (Math.random() - 0.5) * 10,
      bidPrice: 99.5 + (Math.random() - 0.5) * 5,
      askPrice: 100.5 + (Math.random() - 0.5) * 5,
      volume24h: Math.floor(Math.random() * 1000000),
      priceChange24h: (Math.random() - 0.5) * 2,
      volatility: Math.random() * 0.1,
      lastUpdated: new Date()
    };

    res.json({
      success: true,
      data: marketData
    });

  } catch (error) {
    logger.error('Failed to get market data:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get market data'
    });
  }
});

/**
 * Get trade history for user
 */
router.get('/trade-history', authenticateUser, async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 50, offset = 0 } = req.query;

    // This would typically fetch from database
    // For now, return mock data
    const tradeHistory = {
      trades: [],
      total: 0,
      limit: Number(limit),
      offset: Number(offset)
    };

    res.json({
      success: true,
      data: tradeHistory
    });

  } catch (error) {
    logger.error('Failed to get trade history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get trade history'
    });
  }
});

export default router;