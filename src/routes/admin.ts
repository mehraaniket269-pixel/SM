import { Router } from 'express';
import { adminService } from '../services/admin-service';
import { monitoringService } from '../services/monitoring-service';
import { complianceService } from '../services/compliance-service';
import { authMiddleware } from '../middleware/auth';
import { logger } from '../utils/logger';

const router = Router();

// Admin authentication middleware
const adminAuthMiddleware = (req: any, res: any, next: any) => {
  if (!req.user?.isAdmin) {
    return res.status(403).json({
      success: false,
      error: 'Admin access required'
    });
  }
  next();
};

// Get admin dashboard data
router.get('/dashboard', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const dashboardData = await adminService.getDashboardData();
    
    res.json({
      success: true,
      data: dashboardData
    });
  } catch (error) {
    logger.error('Failed to get dashboard data:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get dashboard data'
    });
  }
});

// Get system health
router.get('/system/health', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const systemHealth = await monitoringService.getSystemHealth();
    
    res.json({
      success: true,
      data: systemHealth
    });
  } catch (error) {
    logger.error('Failed to get system health:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get system health'
    });
  }
});

// Get system configuration
router.get('/system/config', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const config = await adminService.getSystemConfiguration();
    
    res.json({
      success: true,
      data: config
    });
  } catch (error) {
    logger.error('Failed to get system configuration:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get system configuration'
    });
  }
});

// Update system configuration
router.put('/system/config', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const updates = req.body;
    await adminService.updateSystemConfiguration(updates);
    
    res.json({
      success: true,
      message: 'System configuration updated successfully'
    });
  } catch (error) {
    logger.error('Failed to update system configuration:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update system configuration'
    });
  }
});

// Get alerts
router.get('/alerts', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const resolved = req.query.resolved === 'true';
    const alerts = await monitoringService.getAlerts(resolved);
    
    res.json({
      success: true,
      data: alerts,
      count: alerts.length
    });
  } catch (error) {
    logger.error('Failed to get alerts:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get alerts'
    });
  }
});

// Resolve alert
router.post('/alerts/:alertId/resolve', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const { alertId } = req.params;
    await monitoringService.resolveAlert(alertId);
    
    res.json({
      success: true,
      message: 'Alert resolved successfully'
    });
  } catch (error) {
    logger.error('Failed to resolve alert:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to resolve alert'
    });
  }
});

// Get metrics history
router.get('/metrics/:type', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const { type } = req.params;
    const hours = parseInt(req.query.hours as string) || 24;
    
    if (!['system', 'application', 'blockchain'].includes(type)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid metrics type'
      });
    }

    const metrics = await monitoringService.getMetricsHistory(type as any, hours);
    
    res.json({
      success: true,
      data: metrics,
      count: metrics.length
    });
  } catch (error) {
    logger.error('Failed to get metrics history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get metrics history'
    });
  }
});

// Get user management statistics
router.get('/users/stats', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const stats = await adminService.getUserManagementStats();
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Failed to get user stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get user statistics'
    });
  }
});

// Suspend user
router.post('/users/:userId/suspend', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;
    const { reason } = req.body;
    const adminId = req.user?.id;
    
    if (!reason) {
      return res.status(400).json({
        success: false,
        error: 'Suspension reason is required'
      });
    }
    
    await adminService.suspendUser(userId, reason, adminId);
    
    res.json({
      success: true,
      message: 'User suspended successfully'
    });
  } catch (error) {
    logger.error('Failed to suspend user:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to suspend user'
    });
  }
});

// Unsuspend user
router.post('/users/:userId/unsuspend', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const { userId } = req.params;
    const adminId = req.user?.id;
    
    await adminService.unsuspendUser(userId, adminId);
    
    res.json({
      success: true,
      message: 'User unsuspended successfully'
    });
  } catch (error) {
    logger.error('Failed to unsuspend user:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to unsuspend user'
    });
  }
});

// Enable maintenance mode
router.post('/system/maintenance/enable', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const { reason } = req.body;
    const adminId = req.user?.id;
    
    if (!reason) {
      return res.status(400).json({
        success: false,
        error: 'Maintenance reason is required'
      });
    }
    
    await adminService.enableMaintenanceMode(adminId, reason);
    
    res.json({
      success: true,
      message: 'Maintenance mode enabled'
    });
  } catch (error) {
    logger.error('Failed to enable maintenance mode:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to enable maintenance mode'
    });
  }
});

// Disable maintenance mode
router.post('/system/maintenance/disable', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const adminId = req.user?.id;
    await adminService.disableMaintenanceMode(adminId);
    
    res.json({
      success: true,
      message: 'Maintenance mode disabled'
    });
  } catch (error) {
    logger.error('Failed to disable maintenance mode:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to disable maintenance mode'
    });
  }
});

// Get compliance statistics
router.get('/compliance/stats', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const stats = await complianceService.getComplianceStatistics();
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Failed to get compliance stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get compliance statistics'
    });
  }
});

// Get suspicious activities
router.get('/compliance/suspicious-activities', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const status = req.query.status as any;
    const activities = await complianceService.getSuspiciousActivities(status);
    
    res.json({
      success: true,
      data: activities,
      count: activities.length
    });
  } catch (error) {
    logger.error('Failed to get suspicious activities:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get suspicious activities'
    });
  }
});

// Investigate suspicious activity
router.post('/compliance/suspicious-activities/:activityId/investigate', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const { activityId } = req.params;
    const adminId = req.user?.id;
    
    await complianceService.investigateSuspiciousActivity(activityId, adminId);
    
    res.json({
      success: true,
      message: 'Investigation started'
    });
  } catch (error) {
    logger.error('Failed to start investigation:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to start investigation'
    });
  }
});

// Resolve suspicious activity
router.post('/compliance/suspicious-activities/:activityId/resolve', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const { activityId } = req.params;
    const { resolution } = req.body;
    const adminId = req.user?.id;
    
    if (!resolution) {
      return res.status(400).json({
        success: false,
        error: 'Resolution is required'
      });
    }
    
    await complianceService.resolveSuspiciousActivity(activityId, resolution, adminId);
    
    res.json({
      success: true,
      message: 'Suspicious activity resolved'
    });
  } catch (error) {
    logger.error('Failed to resolve suspicious activity:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to resolve suspicious activity'
    });
  }
});

// Generate system report
router.post('/reports/generate', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const { reportType } = req.body;
    const adminId = req.user?.id;
    
    if (!['DAILY', 'WEEKLY', 'MONTHLY'].includes(reportType)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid report type'
      });
    }
    
    const report = await adminService.generateSystemReport(reportType, adminId);
    
    res.json({
      success: true,
      data: report
    });
  } catch (error) {
    logger.error('Failed to generate report:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to generate report'
    });
  }
});

// Get audit log
router.get('/audit-log', authMiddleware, adminAuthMiddleware, async (req, res) => {
  try {
    const startDate = req.query.startDate ? new Date(req.query.startDate as string) : new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const endDate = req.query.endDate ? new Date(req.query.endDate as string) : new Date();
    
    const auditLog = await adminService.getAuditLog(startDate, endDate);
    
    res.json({
      success: true,
      data: auditLog,
      count: auditLog.length
    });
  } catch (error) {
    logger.error('Failed to get audit log:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get audit log'
    });
  }
});

export default router;