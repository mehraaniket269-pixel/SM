import { Router, Request, Response } from 'express';
import { complianceService } from '../services/compliance-service';
import { authMiddleware } from '../middleware/auth';
import { validateRequest } from '../middleware/validation';
import { logger } from '../utils/logger';
import Joi from 'joi';

const router = Router();

// Validation schemas
const reportRequestSchema = Joi.object({
  reportType: Joi.string().valid('SAR', 'CTR', 'TRANSACTION_MONITORING', 'KYC_REVIEW', 'RISK_ASSESSMENT').required(),
  startDate: Joi.date().iso().required(),
  endDate: Joi.date().iso().required(),
  filters: Joi.object({
    userId: Joi.string().optional(),
    transactionType: Joi.string().optional(),
    amountThreshold: Joi.number().optional(),
    riskLevel: Joi.string().valid('LOW', 'MEDIUM', 'HIGH', 'CRITICAL').optional()
  }).optional()
});

const alertConfigSchema = Joi.object({
  name: Joi.string().required(),
  type: Joi.string().valid('TRANSACTION_AMOUNT', 'VELOCITY', 'PATTERN', 'GEOGRAPHIC', 'BLACKLIST').required(),
  conditions: Joi.object({
    threshold: Joi.number().optional(),
    timeWindow: Joi.string().optional(),
    pattern: Joi.string().optional(),
    countries: Joi.array().items(Joi.string()).optional()
  }).required(),
  severity: Joi.string().valid('LOW', 'MEDIUM', 'HIGH', 'CRITICAL').required(),
  enabled: Joi.boolean().default(true)
});

// Get compliance dashboard overview
router.get('/dashboard', authMiddleware, async (req: Request, res: Response) => {
  try {
    const dashboard = await complianceService.getComplianceDashboard();
    
    res.json({
      success: true,
      data: dashboard
    });
  } catch (error) {
    logger.error('Failed to get compliance dashboard:', error);
    res.status(500).json({ error: 'Failed to get compliance dashboard' });
  }
});

// Get suspicious activity alerts
router.get('/alerts', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { status, severity, page = 1, limit = 50 } = req.query;
    
    const alerts = await complianceService.getSuspiciousActivityAlerts({
      status: status as string,
      severity: severity as string,
      page: parseInt(page as string),
      limit: parseInt(limit as string)
    });
    
    res.json({
      success: true,
      data: alerts
    });
  } catch (error) {
    logger.error('Failed to get suspicious activity alerts:', error);
    res.status(500).json({ error: 'Failed to get alerts' });
  }
});

// Update alert status
router.patch('/alerts/:alertId/status', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { alertId } = req.params;
    const { status, notes } = req.body;
    const userId = req.user?.id;

    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }

    const alert = await complianceService.updateAlertStatus(alertId, status, notes, userId);
    
    res.json({
      success: true,
      data: alert
    });
  } catch (error) {
    logger.error('Failed to update alert status:', error);
    res.status(500).json({ error: 'Failed to update alert status' });
  }
});

// Generate compliance report
router.post('/reports', authMiddleware, validateRequest(reportRequestSchema), async (req: Request, res: Response) => {
  try {
    const { reportType, startDate, endDate, filters } = req.body;
    const userId = req.user?.id;

    const report = await complianceService.generateComplianceReport({
      reportType,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      filters,
      requestedBy: userId
    });
    
    res.json({
      success: true,
      data: report
    });
  } catch (error) {
    logger.error('Failed to generate compliance report:', error);
    res.status(500).json({ error: 'Failed to generate report' });
  }
});

// Get compliance reports
router.get('/reports', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { reportType, status, page = 1, limit = 20 } = req.query;
    
    const reports = await complianceService.getComplianceReports({
      reportType: reportType as string,
      status: status as string,
      page: parseInt(page as string),
      limit: parseInt(limit as string)
    });
    
    res.json({
      success: true,
      data: reports
    });
  } catch (error) {
    logger.error('Failed to get compliance reports:', error);
    res.status(500).json({ error: 'Failed to get reports' });
  }
});

// Download compliance report
router.get('/reports/:reportId/download', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { reportId } = req.params;
    const { format = 'pdf' } = req.query;
    
    const reportData = await complianceService.downloadComplianceReport(reportId, format as string);
    
    res.setHeader('Content-Type', format === 'pdf' ? 'application/pdf' : 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=compliance-report-${reportId}.${format}`);
    res.send(reportData);
  } catch (error) {
    logger.error('Failed to download compliance report:', error);
    res.status(500).json({ error: 'Failed to download report' });
  }
});

// Get transaction monitoring results
router.get('/monitoring/transactions', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { startDate, endDate, riskLevel, page = 1, limit = 50 } = req.query;
    
    const results = await complianceService.getTransactionMonitoringResults({
      startDate: startDate ? new Date(startDate as string) : undefined,
      endDate: endDate ? new Date(endDate as string) : undefined,
      riskLevel: riskLevel as string,
      page: parseInt(page as string),
      limit: parseInt(limit as string)
    });
    
    res.json({
      success: true,
      data: results
    });
  } catch (error) {
    logger.error('Failed to get transaction monitoring results:', error);
    res.status(500).json({ error: 'Failed to get monitoring results' });
  }
});

// Get KYC review queue
router.get('/kyc/review-queue', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { status, priority, page = 1, limit = 50 } = req.query;
    
    const queue = await complianceService.getKYCReviewQueue({
      status: status as string,
      priority: priority as string,
      page: parseInt(page as string),
      limit: parseInt(limit as string)
    });
    
    res.json({
      success: true,
      data: queue
    });
  } catch (error) {
    logger.error('Failed to get KYC review queue:', error);
    res.status(500).json({ error: 'Failed to get KYC review queue' });
  }
});

// Update KYC review status
router.patch('/kyc/:userId/review', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;
    const { status, notes, riskLevel } = req.body;
    const reviewerId = req.user?.id;

    const review = await complianceService.updateKYCReview(userId, {
      status,
      notes,
      riskLevel,
      reviewerId
    });
    
    res.json({
      success: true,
      data: review
    });
  } catch (error) {
    logger.error('Failed to update KYC review:', error);
    res.status(500).json({ error: 'Failed to update KYC review' });
  }
});

// Get compliance metrics
router.get('/metrics', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { period = '30d' } = req.query;
    
    const metrics = await complianceService.getComplianceMetrics(period as string);
    
    res.json({
      success: true,
      data: metrics
    });
  } catch (error) {
    logger.error('Failed to get compliance metrics:', error);
    res.status(500).json({ error: 'Failed to get compliance metrics' });
  }
});

// Get alert configurations
router.get('/alert-configs', authMiddleware, async (req: Request, res: Response) => {
  try {
    const configs = await complianceService.getAlertConfigurations();
    
    res.json({
      success: true,
      data: configs
    });
  } catch (error) {
    logger.error('Failed to get alert configurations:', error);
    res.status(500).json({ error: 'Failed to get alert configurations' });
  }
});

// Create alert configuration
router.post('/alert-configs', authMiddleware, validateRequest(alertConfigSchema), async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    const config = await complianceService.createAlertConfiguration({
      ...req.body,
      createdBy: userId
    });
    
    res.status(201).json({
      success: true,
      data: config
    });
  } catch (error) {
    logger.error('Failed to create alert configuration:', error);
    res.status(500).json({ error: 'Failed to create alert configuration' });
  }
});

// Update alert configuration
router.put('/alert-configs/:configId', authMiddleware, validateRequest(alertConfigSchema), async (req: Request, res: Response) => {
  try {
    const { configId } = req.params;
    const userId = req.user?.id;
    
    const config = await complianceService.updateAlertConfiguration(configId, {
      ...req.body,
      updatedBy: userId
    });
    
    res.json({
      success: true,
      data: config
    });
  } catch (error) {
    logger.error('Failed to update alert configuration:', error);
    res.status(500).json({ error: 'Failed to update alert configuration' });
  }
});

// Delete alert configuration
router.delete('/alert-configs/:configId', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { configId } = req.params;
    
    await complianceService.deleteAlertConfiguration(configId);
    
    res.json({
      success: true,
      message: 'Alert configuration deleted'
    });
  } catch (error) {
    logger.error('Failed to delete alert configuration:', error);
    res.status(500).json({ error: 'Failed to delete alert configuration' });
  }
});

// Get regulatory requirements
router.get('/regulatory-requirements', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { jurisdiction } = req.query;
    
    const requirements = await complianceService.getRegulatoryRequirements(jurisdiction as string);
    
    res.json({
      success: true,
      data: requirements
    });
  } catch (error) {
    logger.error('Failed to get regulatory requirements:', error);
    res.status(500).json({ error: 'Failed to get regulatory requirements' });
  }
});

// Submit regulatory filing
router.post('/regulatory-filings', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { filingType, data, jurisdiction } = req.body;
    const userId = req.user?.id;

    if (!filingType || !data) {
      return res.status(400).json({ error: 'Filing type and data are required' });
    }

    const filing = await complianceService.submitRegulatoryFiling({
      filingType,
      data,
      jurisdiction,
      submittedBy: userId
    });
    
    res.status(201).json({
      success: true,
      data: filing
    });
  } catch (error) {
    logger.error('Failed to submit regulatory filing:', error);
    res.status(500).json({ error: 'Failed to submit regulatory filing' });
  }
});

// Get audit trail
router.get('/audit-trail', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { entityType, entityId, startDate, endDate, page = 1, limit = 100 } = req.query;
    
    const auditTrail = await complianceService.getAuditTrail({
      entityType: entityType as string,
      entityId: entityId as string,
      startDate: startDate ? new Date(startDate as string) : undefined,
      endDate: endDate ? new Date(endDate as string) : undefined,
      page: parseInt(page as string),
      limit: parseInt(limit as string)
    });
    
    res.json({
      success: true,
      data: auditTrail
    });
  } catch (error) {
    logger.error('Failed to get audit trail:', error);
    res.status(500).json({ error: 'Failed to get audit trail' });
  }
});

export default router;