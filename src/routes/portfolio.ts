import { Router } from 'express';
import { portfolioService } from '../services/portfolio-service';
import { authMiddleware } from '../middleware/auth';
import { logger } from '../utils/logger';

const router = Router();

// Get user portfolio
router.get('/', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'User not authenticated'
      });
    }

    const portfolio = await portfolioService.getPortfolio(userId);
    const metrics = await portfolioService.calculatePortfolioMetrics(portfolio);
    
    res.json({
      success: true,
      portfolio,
      metrics
    });
  } catch (error) {
    logger.error('Failed to get portfolio:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get portfolio'
    });
  }
});

// Get bond holdings
router.get('/holdings', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'User not authenticated'
      });
    }

    const holdings = await portfolioService.getBondHoldings(userId);
    
    res.json({
      success: true,
      holdings
    });
  } catch (error) {
    logger.error('Failed to get bond holdings:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get bond holdings'
    });
  }
});

// Get transaction history
router.get('/transactions', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'User not authenticated'
      });
    }

    const limit = parseInt(req.query.limit as string) || 100;
    const transactions = await portfolioService.getTransactionHistory(userId, limit);
    
    res.json({
      success: true,
      transactions
    });
  } catch (error) {
    logger.error('Failed to get transaction history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get transaction history'
    });
  }
});

// Export portfolio report
router.get('/export', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'User not authenticated'
      });
    }

    const format = (req.query.format as 'csv' | 'pdf') || 'csv';
    const report = await portfolioService.exportPortfolioReport(userId, format);
    
    const filename = `portfolio-report-${new Date().toISOString().split('T')[0]}.${format}`;
    const contentType = format === 'csv' ? 'text/csv' : 'application/pdf';
    
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(report);
  } catch (error) {
    logger.error('Failed to export portfolio report:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to export portfolio report'
    });
  }
});

// Get portfolio analytics
router.get('/analytics', authMiddleware, async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'User not authenticated'
      });
    }

    const portfolio = await portfolioService.getPortfolio(userId);
    const metrics = await portfolioService.calculatePortfolioMetrics(portfolio);
    
    // Additional analytics calculations
    const analytics = {
      ...metrics,
      assetAllocation: this.calculateAssetAllocation(portfolio),
      riskBreakdown: this.calculateRiskBreakdown(portfolio),
      performanceHistory: await this.getPerformanceHistory(userId),
      benchmarkComparison: await this.getBenchmarkComparison(userId)
    };
    
    res.json({
      success: true,
      analytics
    });
  } catch (error) {
    logger.error('Failed to get portfolio analytics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get portfolio analytics'
    });
  }
});

// Helper methods (would be moved to service in production)
function calculateAssetAllocation(portfolio: any) {
  // Calculate allocation by sector, credit rating, maturity, etc.
  return {
    bySector: {},
    byCreditRating: {},
    byMaturity: {}
  };
}

function calculateRiskBreakdown(portfolio: any) {
  return {
    creditRisk: 0,
    interestRateRisk: 0,
    liquidityRisk: 0,
    concentrationRisk: 0
  };
}

async function getPerformanceHistory(userId: string) {
  // Return historical performance data
  return [];
}

async function getBenchmarkComparison(userId: string) {
  // Compare portfolio performance to benchmarks
  return {
    vsGovernmentBonds: 0,
    vsCorporateBondIndex: 0,
    vsEquityMarket: 0
  };
}

export default router;