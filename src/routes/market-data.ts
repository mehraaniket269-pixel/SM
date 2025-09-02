import { Router } from 'express';
import { marketDataService } from '../services/market-data-service';
import { analyticsService } from '../services/analytics-service';
import { authMiddleware } from '../middleware/auth';
import { logger } from '../utils/logger';

const router = Router();

// Get market data for a specific bond
router.get('/bonds/:bondId', async (req, res) => {
  try {
    const { bondId } = req.params;
    const marketData = await marketDataService.getMarketData(bondId);
    
    if (!marketData) {
      return res.status(404).json({
        success: false,
        error: 'Market data not found for bond'
      });
    }

    res.json({
      success: true,
      data: marketData
    });
  } catch (error) {
    logger.error('Failed to get bond market data:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get market data'
    });
  }
});

// Get all market data
router.get('/bonds', async (req, res) => {
  try {
    const allMarketData = await marketDataService.getAllMarketData();
    
    res.json({
      success: true,
      data: allMarketData,
      count: allMarketData.length
    });
  } catch (error) {
    logger.error('Failed to get all market data:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get market data'
    });
  }
});

// Get yield curve
router.get('/yield-curve/:sector/:rating', async (req, res) => {
  try {
    const { sector, rating } = req.params;
    const yieldCurve = await marketDataService.getYieldCurve(sector, rating);
    
    if (!yieldCurve) {
      return res.status(404).json({
        success: false,
        error: 'Yield curve not found'
      });
    }

    res.json({
      success: true,
      data: yieldCurve
    });
  } catch (error) {
    logger.error('Failed to get yield curve:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get yield curve'
    });
  }
});

// Get all yield curves
router.get('/yield-curves', async (req, res) => {
  try {
    const yieldCurves = await marketDataService.getAllYieldCurves();
    
    res.json({
      success: true,
      data: yieldCurves,
      count: yieldCurves.length
    });
  } catch (error) {
    logger.error('Failed to get yield curves:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get yield curves'
    });
  }
});

// Get market depth for a bond
router.get('/depth/:bondId', async (req, res) => {
  try {
    const { bondId } = req.params;
    const marketDepth = await marketDataService.getMarketDepth(bondId);
    
    if (!marketDepth) {
      return res.status(404).json({
        success: false,
        error: 'Market depth not found for bond'
      });
    }

    res.json({
      success: true,
      data: marketDepth
    });
  } catch (error) {
    logger.error('Failed to get market depth:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get market depth'
    });
  }
});

// Get historical data
router.get('/history/:bondId', async (req, res) => {
  try {
    const { bondId } = req.params;
    const { startDate, endDate, period } = req.query;
    
    let start: Date, end: Date;
    
    if (startDate && endDate) {
      start = new Date(startDate as string);
      end = new Date(endDate as string);
    } else {
      // Default to last 30 days
      end = new Date();
      start = new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    const historicalData = await marketDataService.getHistoricalData(bondId, start, end);
    
    res.json({
      success: true,
      data: historicalData,
      count: historicalData.length,
      period: { start, end }
    });
  } catch (error) {
    logger.error('Failed to get historical data:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get historical data'
    });
  }
});

// Get bond performance metrics
router.get('/performance/:bondId', authMiddleware, async (req, res) => {
  try {
    const { bondId } = req.params;
    const metrics = await analyticsService.getBondPerformanceMetrics(bondId);
    
    res.json({
      success: true,
      data: metrics
    });
  } catch (error) {
    logger.error('Failed to get bond performance metrics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get performance metrics'
    });
  }
});

// Get sector analysis
router.get('/sectors', async (req, res) => {
  try {
    const sectorAnalysis = await analyticsService.getSectorAnalysis();
    
    res.json({
      success: true,
      data: sectorAnalysis
    });
  } catch (error) {
    logger.error('Failed to get sector analysis:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get sector analysis'
    });
  }
});

// Get market summary
router.get('/summary', async (req, res) => {
  try {
    const marketSummary = await analyticsService.getMarketSummary();
    
    res.json({
      success: true,
      data: marketSummary
    });
  } catch (error) {
    logger.error('Failed to get market summary:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get market summary'
    });
  }
});

// Get volatility for a bond
router.get('/volatility/:bondId', async (req, res) => {
  try {
    const { bondId } = req.params;
    const days = parseInt(req.query.days as string) || 30;
    
    const volatility = await marketDataService.calculateVolatility(bondId, days);
    
    res.json({
      success: true,
      data: {
        bondId,
        volatility,
        period: `${days} days`,
        annualized: true
      }
    });
  } catch (error) {
    logger.error('Failed to get volatility:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get volatility'
    });
  }
});

// Get yield curve analysis
router.get('/yield-curve-analysis/:sector/:rating', authMiddleware, async (req, res) => {
  try {
    const { sector, rating } = req.params;
    const analysis = await analyticsService.generateYieldCurveAnalysis(sector, rating);
    
    res.json({
      success: true,
      data: analysis
    });
  } catch (error) {
    logger.error('Failed to get yield curve analysis:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get yield curve analysis'
    });
  }
});

export default router;