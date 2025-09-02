import { Router, Request, Response } from 'express';
import { notificationService } from '../services/notification-service';
import { authMiddleware } from '../middleware/auth';
import { validateRequest } from '../middleware/validation';
import { logger } from '../utils/logger';
import Joi from 'joi';

const router = Router();

// Validation schemas
const alertSchema = Joi.object({
  type: Joi.string().valid('PRICE', 'YIELD', 'VOLUME', 'COUPON', 'MATURITY', 'RISK').required(),
  bondId: Joi.string().optional(),
  condition: Joi.object({
    operator: Joi.string().valid('>', '<', '>=', '<=', '==', '!=').required(),
    value: Joi.number().required(),
    percentage: Joi.boolean().default(false)
  }).required(),
  enabled: Joi.boolean().default(true),
  channels: Joi.array().items(Joi.string().valid('EMAIL', 'SMS', 'PUSH', 'WEBHOOK')).min(1).required()
});

const notificationPreferencesSchema = Joi.object({
  email: Joi.object({
    enabled: Joi.boolean().default(true),
    address: Joi.string().email().optional(),
    frequency: Joi.string().valid('IMMEDIATE', 'HOURLY', 'DAILY', 'WEEKLY').default('IMMEDIATE')
  }).optional(),
  sms: Joi.object({
    enabled: Joi.boolean().default(false),
    phoneNumber: Joi.string().optional(),
    frequency: Joi.string().valid('IMMEDIATE', 'HOURLY', 'DAILY').default('IMMEDIATE')
  }).optional(),
  push: Joi.object({
    enabled: Joi.boolean().default(true),
    frequency: Joi.string().valid('IMMEDIATE', 'HOURLY', 'DAILY').default('IMMEDIATE')
  }).optional(),
  webhook: Joi.object({
    enabled: Joi.boolean().default(false),
    url: Joi.string().uri().optional(),
    secret: Joi.string().optional()
  }).optional()
});

// Get user notifications
router.get('/', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const { page = 1, limit = 50, unreadOnly = false } = req.query;
    const notifications = await notificationService.getUserNotifications(
      userId,
      parseInt(page as string),
      parseInt(limit as string),
      unreadOnly === 'true'
    );

    res.json({
      success: true,
      data: notifications
    });
  } catch (error) {
    logger.error('Failed to get notifications:', error);
    res.status(500).json({ error: 'Failed to get notifications' });
  }
});

// Mark notification as read
router.patch('/:notificationId/read', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    const { notificationId } = req.params;

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    await notificationService.markAsRead(notificationId, userId);
    
    res.json({
      success: true,
      message: 'Notification marked as read'
    });
  } catch (error) {
    logger.error('Failed to mark notification as read:', error);
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
});

// Mark all notifications as read
router.patch('/read-all', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    await notificationService.markAllAsRead(userId);
    
    res.json({
      success: true,
      message: 'All notifications marked as read'
    });
  } catch (error) {
    logger.error('Failed to mark all notifications as read:', error);
    res.status(500).json({ error: 'Failed to mark all notifications as read' });
  }
});

// Delete notification
router.delete('/:notificationId', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    const { notificationId } = req.params;

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    await notificationService.deleteNotification(notificationId, userId);
    
    res.json({
      success: true,
      message: 'Notification deleted'
    });
  } catch (error) {
    logger.error('Failed to delete notification:', error);
    res.status(500).json({ error: 'Failed to delete notification' });
  }
});

// Get user alerts
router.get('/alerts', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const alerts = await notificationService.getUserAlerts(userId);
    
    res.json({
      success: true,
      data: alerts
    });
  } catch (error) {
    logger.error('Failed to get alerts:', error);
    res.status(500).json({ error: 'Failed to get alerts' });
  }
});

// Create alert
router.post('/alerts', authMiddleware, validateRequest(alertSchema), async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const alertData = { ...req.body, userId };
    const alert = await notificationService.createAlert(alertData);
    
    res.status(201).json({
      success: true,
      data: alert
    });
  } catch (error) {
    logger.error('Failed to create alert:', error);
    res.status(500).json({ error: 'Failed to create alert' });
  }
});

// Update alert
router.put('/alerts/:alertId', authMiddleware, validateRequest(alertSchema), async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    const { alertId } = req.params;

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const alert = await notificationService.updateAlert(alertId, userId, req.body);
    
    res.json({
      success: true,
      data: alert
    });
  } catch (error) {
    logger.error('Failed to update alert:', error);
    res.status(500).json({ error: 'Failed to update alert' });
  }
});

// Delete alert
router.delete('/alerts/:alertId', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    const { alertId } = req.params;

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    await notificationService.deleteAlert(alertId, userId);
    
    res.json({
      success: true,
      message: 'Alert deleted'
    });
  } catch (error) {
    logger.error('Failed to delete alert:', error);
    res.status(500).json({ error: 'Failed to delete alert' });
  }
});

// Toggle alert
router.patch('/alerts/:alertId/toggle', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    const { alertId } = req.params;

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const alert = await notificationService.toggleAlert(alertId, userId);
    
    res.json({
      success: true,
      data: alert
    });
  } catch (error) {
    logger.error('Failed to toggle alert:', error);
    res.status(500).json({ error: 'Failed to toggle alert' });
  }
});

// Get notification preferences
router.get('/preferences', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const preferences = await notificationService.getNotificationPreferences(userId);
    
    res.json({
      success: true,
      data: preferences
    });
  } catch (error) {
    logger.error('Failed to get notification preferences:', error);
    res.status(500).json({ error: 'Failed to get notification preferences' });
  }
});

// Update notification preferences
router.put('/preferences', authMiddleware, validateRequest(notificationPreferencesSchema), async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const preferences = await notificationService.updateNotificationPreferences(userId, req.body);
    
    res.json({
      success: true,
      data: preferences
    });
  } catch (error) {
    logger.error('Failed to update notification preferences:', error);
    res.status(500).json({ error: 'Failed to update notification preferences' });
  }
});

// Test notification
router.post('/test', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    const { channel, message } = req.body;

    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    if (!channel || !message) {
      return res.status(400).json({ error: 'Channel and message required' });
    }

    await notificationService.sendTestNotification(userId, channel, message);
    
    res.json({
      success: true,
      message: 'Test notification sent'
    });
  } catch (error) {
    logger.error('Failed to send test notification:', error);
    res.status(500).json({ error: 'Failed to send test notification' });
  }
});

// Get notification statistics
router.get('/stats', authMiddleware, async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'User not authenticated' });
    }

    const stats = await notificationService.getNotificationStats(userId);
    
    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Failed to get notification stats:', error);
    res.status(500).json({ error: 'Failed to get notification stats' });
  }
});

// Webhook endpoint for external notifications
router.post('/webhook/:userId/:secret', async (req: Request, res: Response) => {
  try {
    const { userId, secret } = req.params;
    const payload = req.body;

    const isValid = await notificationService.validateWebhookSecret(userId, secret);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid webhook secret' });
    }

    await notificationService.processWebhookNotification(userId, payload);
    
    res.json({
      success: true,
      message: 'Webhook processed'
    });
  } catch (error) {
    logger.error('Failed to process webhook:', error);
    res.status(500).json({ error: 'Failed to process webhook' });
  }
});

export default router;