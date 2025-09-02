import { Router, Request, Response } from 'express';
import { analyticsService } from '../services/analytics-service';
import { authMiddleware } from '../middleware/auth';
import { validateRequest } from '../middleware/validation';
import { logger } from '../utils/logger';
import Joi from 'joi';

const router = Router();

// Validation schemas
const dateRangeSchema = Joi.object({
  startDate: Joi.date().iso().optional(),
  endDate: Joi.date().iso().optional(),
  period: Joi.string().valid('1d', '7d', '30d', '90d', '1y').default('30d')
});

const bondAnalysisSchema = Joi.object({
  bondIds: Joi.array().items(Joi.string()).min(1).max(50).optional(),
  sector: Joi.string().optional(),
  creditRating: Joi.string().valid('AAA', 'AA', 'A', 'BBB', 'BB', 'B', 'CCC', 'CC', 'C', 'D').optional(),
  maturityRange: Joi.object({
    min: Joi.number().min(0).optional(),
    max: Joi.number().min(0).optional()
  }).optional()
});

// Get comprehensive market analytics
router.get('/market-overview', async (req: Request, res: Response) => {
  try {
    const { error, value } = dateRangeSchema.validate(req.query);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const { startDate, endDate, period } = value;
    const overview = await analyticsService.getMarketOverview(startDate, endDate, period);
    
    res.json({ 
      success: true,
      data: overview,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Failed to get market overview:', error);
    res.status(500).json({ error: 'Failed to get market overview' });
  }
});

// Get bond performance comparison
router.post('/bonds/compare', authMiddleware, validateRequest(bondAnalysisSchema), async (req: Request, res: Response) => {
  try {
    const { bondIds, sector, creditRating, maturityRange } = req.body;
    const comparison = await analyticsService.compareBondPerformance({
      bondIds,
      sector,
      creditRating,
      maturityRange
    });
    
    res.json({
      success: true,
      data: comparison
    });
  } catch (error) {
    logger.error('Failed to compare bond performance:', error);
    res.status(500).json({ error: 'Failed to compare bond performance' });
  }
});

// Get sector performance analysis
router.get('/sectors/performance', async (req: Request, res: Response) => {
  try {
    const { error, value } = dateRangeSchema.validate(req.query);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const { startDate, endDate, period } = value;
    const sectorPerformance = await analyticsService.getSectorPerformance(startDate, endDate, period);
    
    res.json({
      success: true,
      data: sectorPerformance
    });
  } catch (error) {
    logger.error('Failed to get sector performance:', error);
    res.status(500).json({ error: 'Failed to get sector performance' });
  }
});

// Get yield curve analytics
router.get('/yield-curves/analytics', async (req: Request, res: Response) => {
  try {
    const { sector, creditRating } = req.query;
    const analytics = await analyticsService.getYieldCurveAnalytics(
      sector as string,
      creditRating as string
    );
    
    res.json({
      success: true,
      data: analytics
    });
  } catch (error) {
    logger.error('Failed to get yield curve analytics:', error);
    res.status(500).json({ error: 'Failed to get yield curve analytics' });
  }
});

// Get trading volume analytics
router.get('/volume/analytics', async (req: Request, res: Response) => {
  try {
    const { error, value } = dateRangeSchema.validate(req.query);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const { startDate, endDate, period } = value;
    const volumeAnalytics = await analyticsService.getVolumeAnalytics(startDate, endDate, period);
    
    res.json({
      success: true,
      data: volumeAnalytics
    });
  } catch (error) {
    logger.error('Failed to get volume analytics:', error);
    res.status(500).json({ error: 'Failed to get volume analytics' });
  }
});

// Get liquidity analytics
router.get('/liquidity/analytics', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { bondId, poolId } = req.query;
    const liquidityAnalytics = await analyticsService.getLiquidityAnalytics(
      bondId as string,
      poolId as string
    );
    
    res.json({
      success: true,
      data: liquidityAnalytics
    });
  } catch (error) {
    logger.error('Failed to get liquidity analytics:', error);
    res.status(500).json({ error: 'Failed to get liquidity analytics' });
  }
});

// Get risk analytics
router.get('/risk/analytics', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { error, value } = dateRangeSchema.validate(req.query);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const { startDate, endDate, period } = value;
    const riskAnalytics = await analyticsService.getRiskAnalytics(startDate, endDate, period);
    
    res.json({
      success: true,
      data: riskAnalytics
    });
  } catch (error) {
    logger.error('Failed to get risk analytics:', error);
    res.status(500).json({ error: 'Failed to get risk analytics' });
  }
});

// Get correlation analysis
router.post('/correlation', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { bondIds, period = '30d' } = req.body;
    
    if (!bondIds || !Array.isArray(bondIds) || bondIds.length < 2) {
      return res.status(400).json({ error: 'At least 2 bond IDs required for correlation analysis' });
    }

    const correlation = await analyticsService.getCorrelationAnalysis(bondIds, period);
    
    res.json({
      success: true,
      data: correlation
    });
  } catch (error) {
    logger.error('Failed to get correlation analysis:', error);
    res.status(500).json({ error: 'Failed to get correlation analysis' });
  }
});

// Get portfolio analytics
router.get('/portfolio/:userId', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { error, value } = dateRangeSchema.validate(req.query);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }

    const { startDate, endDate, period } = value;
    const portfolioAnalytics = await analyticsService.getPortfolioAnalytics(
      userId,
      startDate,
      endDate,
      period
    );
    
    res.json({
      success: true,
      data: portfolioAnalytics
    });
  } catch (error) {
    logger.error('Failed to get portfolio analytics:', error);
    res.status(500).json({ error: 'Failed to get portfolio analytics' });
  }
});

// Get market sentiment analysis
router.get('/sentiment', async (req: Request, res: Response) => {
  try {
    const { sector, timeframe = '24h' } = req.query;
    const sentiment = await analyticsService.getMarketSentiment(
      sector as string,
      timeframe as string
    );
    
    res.json({
      success: true,
      data: sentiment
    });
  } catch (error) {
    logger.error('Failed to get market sentiment:', error);
    res.status(500).json({ error: 'Failed to get market sentiment' });
  }
});

// Get predictive analytics
router.get('/predictions/:bondId', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { bondId } = req.params;
    const { horizon = '30d' } = req.query;
    
    const predictions = await analyticsService.getPredictiveAnalytics(
      bondId,
      horizon as string
    );
    
    res.json({
      success: true,
      data: predictions
    });
  } catch (error) {
    logger.error('Failed to get predictive analytics:', error);
    res.status(500).json({ error: 'Failed to get predictive analytics' });
  }
});

// Get stress test results
router.post('/stress-test', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { scenarios, portfolioId } = req.body;
    
    if (!scenarios || !Array.isArray(scenarios)) {
      return res.status(400).json({ error: 'Stress test scenarios required' });
    }

    const stressTestResults = await analyticsService.runStressTest(scenarios, portfolioId);
    
    res.json({
      success: true,
      data: stressTestResults
    });
  } catch (error) {
    logger.error('Failed to run stress test:', error);
    res.status(500).json({ error: 'Failed to run stress test' });
  }
});

// Get custom analytics report
router.post('/reports/custom', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { reportConfig } = req.body;
    
    if (!reportConfig) {
      return res.status(400).json({ error: 'Report configuration required' });
    }

    const customReport = await analyticsService.generateCustomReport(reportConfig);
    
    res.json({
      success: true,
      data: customReport
    });
  } catch (error) {
    logger.error('Failed to generate custom report:', error);
    res.status(500).json({ error: 'Failed to generate custom report' });
  }
});

// Export analytics data
router.post('/export', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { dataType, format = 'csv', filters } = req.body;
    
    if (!dataType) {
      return res.status(400).json({ error: 'Data type required for export' });
    }

    const exportData = await analyticsService.exportAnalyticsData(dataType, format, filters);
    
    res.setHeader('Content-Type', format === 'csv' ? 'text/csv' : 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename=analytics-${dataType}-${Date.now()}.${format}`);
    res.send(exportData);
  } catch (error) {
    logger.error('Failed to export analytics data:', error);
    res.status(500).json({ error: 'Failed to export analytics data' });
  }
});

export default router;