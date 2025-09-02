import { Router, Request, Response } from 'express';
import { monitoringService } from '../services/monitoring-service';
import { authMiddleware } from '../middleware/auth';
import { logger } from '../utils/logger';

const router = Router();

// Get system health status
router.get('/health', async (req: Request, res: Response) => {
  try {
    const health = await monitoringService.getSystemHealth();
    
    const statusCode = health.status === 'healthy' ? 200 : 
                      health.status === 'degraded' ? 206 : 503;
    
    res.status(statusCode).json({
      success: true,
      data: health
    });
  } catch (error) {
    logger.error('Failed to get system health:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to get system health',
      status: 'unhealthy'
    });
  }
});

// Get detailed system metrics
router.get('/metrics', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { period = '1h' } = req.query;
    const metrics = await monitoringService.getSystemMetrics(period as string);
    
    res.json({
      success: true,
      data: metrics
    });
  } catch (error) {
    logger.error('Failed to get system metrics:', error);
    res.status(500).json({ error: 'Failed to get system metrics' });
  }
});

// Get service status
router.get('/services', authMiddleware, async (req: Request, res: Response) => {
  try {
    const services = await monitoringService.getServiceStatus();
    
    res.json({
      success: true,
      data: services
    });
  } catch (error) {
    logger.error('Failed to get service status:', error);
    res.status(500).json({ error: 'Failed to get service status' });
  }
});

// Get blockchain network status
router.get('/blockchain', authMiddleware, async (req: Request, res: Response) => {
  try {
    const blockchainStatus = await monitoringService.getBlockchainStatus();
    
    res.json({
      success: true,
      data: blockchainStatus
    });
  } catch (error) {
    logger.error('Failed to get blockchain status:', error);
    res.status(500).json({ error: 'Failed to get blockchain status' });
  }
});

// Get performance metrics
router.get('/performance', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { service, period = '1h' } = req.query;
    const performance = await monitoringService.getPerformanceMetrics(
      service as string,
      period as string
    );
    
    res.json({
      success: true,
      data: performance
    });
  } catch (error) {
    logger.error('Failed to get performance metrics:', error);
    res.status(500).json({ error: 'Failed to get performance metrics' });
  }
});

// Get error logs
router.get('/errors', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { level, service, startDate, endDate, page = 1, limit = 50 } = req.query;
    
    const errors = await monitoringService.getErrorLogs({
      level: level as string,
      service: service as string,
      startDate: startDate ? new Date(startDate as string) : undefined,
      endDate: endDate ? new Date(endDate as string) : undefined,
      page: parseInt(page as string),
      limit: parseInt(limit as string)
    });
    
    res.json({
      success: true,
      data: errors
    });
  } catch (error) {
    logger.error('Failed to get error logs:', error);
    res.status(500).json({ error: 'Failed to get error logs' });
  }
});

// Get alerts
router.get('/alerts', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { status, severity, page = 1, limit = 50 } = req.query;
    
    const alerts = await monitoringService.getAlerts({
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
    logger.error('Failed to get alerts:', error);
    res.status(500).json({ error: 'Failed to get alerts' });
  }
});

// Acknowledge alert
router.patch('/alerts/:alertId/acknowledge', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { alertId } = req.params;
    const { notes } = req.body;
    const userId = req.user?.id;
    
    const alert = await monitoringService.acknowledgeAlert(alertId, userId, notes);
    
    res.json({
      success: true,
      data: alert
    });
  } catch (error) {
    logger.error('Failed to acknowledge alert:', error);
    res.status(500).json({ error: 'Failed to acknowledge alert' });
  }
});

// Get uptime statistics
router.get('/uptime', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { service, period = '30d' } = req.query;
    
    const uptime = await monitoringService.getUptimeStats(
      service as string,
      period as string
    );
    
    res.json({
      success: true,
      data: uptime
    });
  } catch (error) {
    logger.error('Failed to get uptime stats:', error);
    res.status(500).json({ error: 'Failed to get uptime stats' });
  }
});

// Get resource usage
router.get('/resources', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { period = '1h' } = req.query;
    
    const resources = await monitoringService.getResourceUsage(period as string);
    
    res.json({
      success: true,
      data: resources
    });
  } catch (error) {
    logger.error('Failed to get resource usage:', error);
    res.status(500).json({ error: 'Failed to get resource usage' });
  }
});

// Get database metrics
router.get('/database', authMiddleware, async (req: Request, res: Response) => {
  try {
    const dbMetrics = await monitoringService.getDatabaseMetrics();
    
    res.json({
      success: true,
      data: dbMetrics
    });
  } catch (error) {
    logger.error('Failed to get database metrics:', error);
    res.status(500).json({ error: 'Failed to get database metrics' });
  }
});

// Get API metrics
router.get('/api', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { period = '1h' } = req.query;
    
    const apiMetrics = await monitoringService.getAPIMetrics(period as string);
    
    res.json({
      success: true,
      data: apiMetrics
    });
  } catch (error) {
    logger.error('Failed to get API metrics:', error);
    res.status(500).json({ error: 'Failed to get API metrics' });
  }
});

// Create custom alert
router.post('/alerts/custom', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { metric, condition, threshold, severity } = req.body;
    const userId = req.user?.id;
    
    if (!metric || !condition || threshold === undefined || !severity) {
      return res.status(400).json({ error: 'Missing required fields' });
    }
    
    const alert = await monitoringService.createCustomAlert({
      metric,
      condition,
      threshold,
      severity,
      createdBy: userId
    });
    
    res.status(201).json({
      success: true,
      data: alert
    });
  } catch (error) {
    logger.error('Failed to create custom alert:', error);
    res.status(500).json({ error: 'Failed to create custom alert' });
  }
});

// Get system dependencies
router.get('/dependencies', authMiddleware, async (req: Request, res: Response) => {
  try {
    const dependencies = await monitoringService.getSystemDependencies();
    
    res.json({
      success: true,
      data: dependencies
    });
  } catch (error) {
    logger.error('Failed to get system dependencies:', error);
    res.status(500).json({ error: 'Failed to get system dependencies' });
  }
});

// Run health check
router.post('/health-check', authMiddleware, async (req: Request, res: Response) => {
  try {
    const { service } = req.body;
    
    const result = await monitoringService.runHealthCheck(service);
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    logger.error('Failed to run health check:', error);
    res.status(500).json({ error: 'Failed to run health check' });
  }
});

// Get monitoring dashboard data
router.get('/dashboard', authMiddleware, async (req: Request, res: Response) => {
  try {
    const dashboard = await monitoringService.getMonitoringDashboard();
    
    res.json({
      success: true,
      data: dashboard
    });
  } catch (error) {
    logger.error('Failed to get monitoring dashboard:', error);
    res.status(500).json({ error: 'Failed to get monitoring dashboard' });
  }
});

export default router;