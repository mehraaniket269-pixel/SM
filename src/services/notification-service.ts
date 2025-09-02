import { EventEmitter } from 'events';
import { logger } from '../utils/logger';
import { marketDataService } from './market-data-service';
import { portfolioService } from './portfolio-service';

export interface NotificationPreferences {
  userId: string;
  priceAlerts: boolean;
  couponPayments: boolean;
  maturityReminders: boolean;
  riskAlerts: boolean;
  marketNews: boolean;
  emailEnabled: boolean;
  smsEnabled: boolean;
  pushEnabled: boolean;
}

export interface PriceAlert {
  id: string;
  userId: string;
  bondId: string;
  alertType: 'ABOVE' | 'BELOW' | 'CHANGE_PERCENT';
  threshold: number;
  currentValue: number;
  isActive: boolean;
  createdAt: Date;
  triggeredAt?: Date;
}

export interface Notification {
  id: string;
  userId: string;
  type: 'PRICE_ALERT' | 'COUPON_PAYMENT' | 'MATURITY_REMINDER' | 'RISK_ALERT' | 'MARKET_NEWS';
  title: string;
  message: string;
  data?: any;
  isRead: boolean;
  createdAt: Date;
  expiresAt?: Date;
}

export class NotificationService extends EventEmitter {
  private priceAlerts: Map<string, PriceAlert> = new Map();
  private notifications: Map<string, Notification[]> = new Map();
  private preferences: Map<string, NotificationPreferences> = new Map();

  constructor() {
    super();
    this.setupMarketDataListeners();
    this.startPeriodicChecks();
  }

  async createPriceAlert(userId: string, bondId: string, alertType: 'ABOVE' | 'BELOW' | 'CHANGE_PERCENT', threshold: number): Promise<string> {
    try {
      const alertId = `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      const alert: PriceAlert = {
        id: alertId,
        userId,
        bondId,
        alertType,
        threshold,
        currentValue: 0,
        isActive: true,
        createdAt: new Date()
      };

      // Get current market data to set baseline
      const marketData = await marketDataService.getMarketData(bondId);
      if (marketData) {
        alert.currentValue = marketData.price;
      }

      this.priceAlerts.set(alertId, alert);
      logger.info(`Price alert created: ${alertId} for user ${userId}`);
      
      return alertId;
    } catch (error) {
      logger.error('Failed to create price alert:', error);
      throw error;
    }
  }

  async deletePriceAlert(userId: string, alertId: string): Promise<void> {
    try {
      const alert = this.priceAlerts.get(alertId);
      if (!alert || alert.userId !== userId) {
        throw new Error('Price alert not found or unauthorized');
      }

      this.priceAlerts.delete(alertId);
      logger.info(`Price alert deleted: ${alertId}`);
    } catch (error) {
      logger.error('Failed to delete price alert:', error);
      throw error;
    }
  }

  async getUserPriceAlerts(userId: string): Promise<PriceAlert[]> {
    try {
      const userAlerts: PriceAlert[] = [];
      for (const alert of this.priceAlerts.values()) {
        if (alert.userId === userId) {
          userAlerts.push(alert);
        }
      }
      return userAlerts;
    } catch (error) {
      logger.error('Failed to get user price alerts:', error);
      throw error;
    }
  }

  async sendNotification(userId: string, type: Notification['type'], title: string, message: string, data?: any): Promise<void> {
    try {
      const notificationId = `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      const notification: Notification = {
        id: notificationId,
        userId,
        type,
        title,
        message,
        data,
        isRead: false,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
      };

      if (!this.notifications.has(userId)) {
        this.notifications.set(userId, []);
      }
      this.notifications.get(userId)!.push(notification);

      // Send via configured channels
      await this.deliverNotification(userId, notification);
      
      this.emit('notificationSent', notification);
      logger.info(`Notification sent to user ${userId}: ${title}`);
    } catch (error) {
      logger.error('Failed to send notification:', error);
      throw error;
    }
  }

  async getUserNotifications(userId: string, unreadOnly: boolean = false): Promise<Notification[]> {
    try {
      const userNotifications = this.notifications.get(userId) || [];
      
      if (unreadOnly) {
        return userNotifications.filter(n => !n.isRead);
      }
      
      return userNotifications.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    } catch (error) {
      logger.error('Failed to get user notifications:', error);
      throw error;
    }
  }

  async markNotificationAsRead(userId: string, notificationId: string): Promise<void> {
    try {
      const userNotifications = this.notifications.get(userId) || [];
      const notification = userNotifications.find(n => n.id === notificationId);
      
      if (!notification) {
        throw new Error('Notification not found');
      }

      notification.isRead = true;
      logger.info(`Notification marked as read: ${notificationId}`);
    } catch (error) {
      logger.error('Failed to mark notification as read:', error);
      throw error;
    }
  }

  async updateNotificationPreferences(userId: string, preferences: Partial<NotificationPreferences>): Promise<void> {
    try {
      const existing = this.preferences.get(userId) || {
        userId,
        priceAlerts: true,
        couponPayments: true,
        maturityReminders: true,
        riskAlerts: true,
        marketNews: false,
        emailEnabled: true,
        smsEnabled: false,
        pushEnabled: true
      };

      const updated = { ...existing, ...preferences };
      this.preferences.set(userId, updated);
      
      logger.info(`Notification preferences updated for user ${userId}`);
    } catch (error) {
      logger.error('Failed to update notification preferences:', error);
      throw error;
    }
  }

  async getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
    try {
      return this.preferences.get(userId) || {
        userId,
        priceAlerts: true,
        couponPayments: true,
        maturityReminders: true,
        riskAlerts: true,
        marketNews: false,
        emailEnabled: true,
        smsEnabled: false,
        pushEnabled: true
      };
    } catch (error) {
      logger.error('Failed to get notification preferences:', error);
      throw error;
    }
  }

  private setupMarketDataListeners(): void {
    marketDataService.on('marketDataUpdate', (marketData) => {
      this.checkPriceAlerts(marketData);
    });
  }

  private async checkPriceAlerts(marketData: any): Promise<void> {
    try {
      for (const alert of this.priceAlerts.values()) {
        if (!alert.isActive || alert.bondId !== marketData.bondId) {
          continue;
        }

        let shouldTrigger = false;
        const currentPrice = marketData.price;
        
        switch (alert.alertType) {
          case 'ABOVE':
            shouldTrigger = currentPrice >= alert.threshold;
            break;
          case 'BELOW':
            shouldTrigger = currentPrice <= alert.threshold;
            break;
          case 'CHANGE_PERCENT':
            const changePercent = Math.abs((currentPrice - alert.currentValue) / alert.currentValue) * 100;
            shouldTrigger = changePercent >= alert.threshold;
            break;
        }

        if (shouldTrigger) {
          await this.triggerPriceAlert(alert, currentPrice);
        }
      }
    } catch (error) {
      logger.error('Failed to check price alerts:', error);
    }
  }

  private async triggerPriceAlert(alert: PriceAlert, currentPrice: number): Promise<void> {
    try {
      alert.isActive = false;
      alert.triggeredAt = new Date();

      const title = `Price Alert Triggered`;
      const message = `${alert.bondId} has ${alert.alertType.toLowerCase()} your threshold of ${alert.threshold}. Current price: ${currentPrice}`;

      await this.sendNotification(alert.userId, 'PRICE_ALERT', title, message, {
        bondId: alert.bondId,
        alertType: alert.alertType,
        threshold: alert.threshold,
        currentPrice
      });

      logger.info(`Price alert triggered: ${alert.id}`);
    } catch (error) {
      logger.error('Failed to trigger price alert:', error);
    }
  }

  private startPeriodicChecks(): void {
    // Check for coupon payments and maturity reminders
    setInterval(() => {
      this.checkCouponPayments();
      this.checkMaturityReminders();
      this.checkRiskAlerts();
    }, 60 * 60 * 1000); // Check every hour

    logger.info('Periodic notification checks started');
  }

  private async checkCouponPayments(): Promise<void> {
    try {
      // In a real implementation, this would check for upcoming coupon payments
      // For now, this is a placeholder
      logger.debug('Checking for coupon payments...');
    } catch (error) {
      logger.error('Failed to check coupon payments:', error);
    }
  }

  private async checkMaturityReminders(): Promise<void> {
    try {
      // In a real implementation, this would check for bonds nearing maturity
      // For now, this is a placeholder
      logger.debug('Checking for maturity reminders...');
    } catch (error) {
      logger.error('Failed to check maturity reminders:', error);
    }
  }

  private async checkRiskAlerts(): Promise<void> {
    try {
      // In a real implementation, this would check for risk threshold breaches
      // For now, this is a placeholder
      logger.debug('Checking for risk alerts...');
    } catch (error) {
      logger.error('Failed to check risk alerts:', error);
    }
  }

  private async deliverNotification(userId: string, notification: Notification): Promise<void> {
    try {
      const preferences = await this.getNotificationPreferences(userId);

      // Deliver via enabled channels
      if (preferences.emailEnabled) {
        await this.sendEmailNotification(userId, notification);
      }

      if (preferences.smsEnabled) {
        await this.sendSMSNotification(userId, notification);
      }

      if (preferences.pushEnabled) {
        await this.sendPushNotification(userId, notification);
      }
    } catch (error) {
      logger.error('Failed to deliver notification:', error);
    }
  }

  private async sendEmailNotification(userId: string, notification: Notification): Promise<void> {
    // Placeholder for email delivery
    logger.debug(`Email notification sent to user ${userId}: ${notification.title}`);
  }

  private async sendSMSNotification(userId: string, notification: Notification): Promise<void> {
    // Placeholder for SMS delivery
    logger.debug(`SMS notification sent to user ${userId}: ${notification.title}`);
  }

  private async sendPushNotification(userId: string, notification: Notification): Promise<void> {
    // Placeholder for push notification delivery
    logger.debug(`Push notification sent to user ${userId}: ${notification.title}`);
  }
}

  async getUserNotifications(userId: string, page: number = 1, limit: number = 50, unreadOnly: boolean = false): Promise<any> {
    try {
      const userNotifications = this.notifications.get(userId) || [];
      
      let filtered = unreadOnly ? userNotifications.filter(n => !n.read) : userNotifications;
      
      // Sort by timestamp (newest first)
      filtered.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
      
      // Pagination
      const startIndex = (page - 1) * limit;
      const endIndex = startIndex + limit;
      const paginatedNotifications = filtered.slice(startIndex, endIndex);
      
      return {
        notifications: paginatedNotifications,
        pagination: {
          page,
          limit,
          total: filtered.length,
          totalPages: Math.ceil(filtered.length / limit)
        },
        unreadCount: userNotifications.filter(n => !n.read).length
      };
    } catch (error) {
      logger.error('Failed to get user notifications:', error);
      throw error;
    }
  }

  async markAsRead(notificationId: string, userId: string): Promise<void> {
    try {
      const userNotifications = this.notifications.get(userId) || [];
      const notification = userNotifications.find(n => n.id === notificationId);
      
      if (notification) {
        notification.read = true;
        notification.readAt = new Date();
        this.notifications.set(userId, userNotifications);
        logger.info(`Notification marked as read: ${notificationId} for user: ${userId}`);
      }
    } catch (error) {
      logger.error('Failed to mark notification as read:', error);
      throw error;
    }
  }

  async markAllAsRead(userId: string): Promise<void> {
    try {
      const userNotifications = this.notifications.get(userId) || [];
      const now = new Date();
      
      userNotifications.forEach(notification => {
        if (!notification.read) {
          notification.read = true;
          notification.readAt = now;
        }
      });
      
      this.notifications.set(userId, userNotifications);
      logger.info(`All notifications marked as read for user: ${userId}`);
    } catch (error) {
      logger.error('Failed to mark all notifications as read:', error);
      throw error;
    }
  }

  async deleteNotification(notificationId: string, userId: string): Promise<void> {
    try {
      const userNotifications = this.notifications.get(userId) || [];
      const filteredNotifications = userNotifications.filter(n => n.id !== notificationId);
      
      this.notifications.set(userId, filteredNotifications);
      logger.info(`Notification deleted: ${notificationId} for user: ${userId}`);
    } catch (error) {
      logger.error('Failed to delete notification:', error);
      throw error;
    }
  }

  async getUserAlerts(userId: string): Promise<Alert[]> {
    try {
      return this.alerts.get(userId) || [];
    } catch (error) {
      logger.error('Failed to get user alerts:', error);
      throw error;
    }
  }

  async createAlert(alertData: any): Promise<Alert> {
    try {
      const alert: Alert = {
        id: this.generateId(),
        userId: alertData.userId,
        type: alertData.type,
        bondId: alertData.bondId,
        condition: alertData.condition,
        enabled: alertData.enabled !== false,
        channels: alertData.channels,
        createdAt: new Date(),
        lastTriggered: null,
        triggerCount: 0
      };

      const userAlerts = this.alerts.get(alertData.userId) || [];
      userAlerts.push(alert);
      this.alerts.set(alertData.userId, userAlerts);

      logger.info(`Alert created: ${alert.id} for user: ${alertData.userId}`);
      return alert;
    } catch (error) {
      logger.error('Failed to create alert:', error);
      throw error;
    }
  }

  async updateAlert(alertId: string, userId: string, updates: any): Promise<Alert> {
    try {
      const userAlerts = this.alerts.get(userId) || [];
      const alertIndex = userAlerts.findIndex(a => a.id === alertId);
      
      if (alertIndex === -1) {
        throw new Error('Alert not found');
      }

      const alert = userAlerts[alertIndex];
      Object.assign(alert, updates);
      
      this.alerts.set(userId, userAlerts);
      logger.info(`Alert updated: ${alertId} for user: ${userId}`);
      
      return alert;
    } catch (error) {
      logger.error('Failed to update alert:', error);
      throw error;
    }
  }

  async deleteAlert(alertId: string, userId: string): Promise<void> {
    try {
      const userAlerts = this.alerts.get(userId) || [];
      const filteredAlerts = userAlerts.filter(a => a.id !== alertId);
      
      this.alerts.set(userId, filteredAlerts);
      logger.info(`Alert deleted: ${alertId} for user: ${userId}`);
    } catch (error) {
      logger.error('Failed to delete alert:', error);
      throw error;
    }
  }

  async toggleAlert(alertId: string, userId: string): Promise<Alert> {
    try {
      const userAlerts = this.alerts.get(userId) || [];
      const alert = userAlerts.find(a => a.id === alertId);
      
      if (!alert) {
        throw new Error('Alert not found');
      }

      alert.enabled = !alert.enabled;
      this.alerts.set(userId, userAlerts);
      
      logger.info(`Alert toggled: ${alertId} (enabled: ${alert.enabled}) for user: ${userId}`);
      return alert;
    } catch (error) {
      logger.error('Failed to toggle alert:', error);
      throw error;
    }
  }

  async getNotificationPreferences(userId: string): Promise<NotificationPreferences> {
    try {
      return this.preferences.get(userId) || this.getDefaultPreferences();
    } catch (error) {
      logger.error('Failed to get notification preferences:', error);
      throw error;
    }
  }

  async updateNotificationPreferences(userId: string, updates: any): Promise<NotificationPreferences> {
    try {
      const currentPreferences = this.preferences.get(userId) || this.getDefaultPreferences();
      const updatedPreferences = { ...currentPreferences, ...updates };
      
      this.preferences.set(userId, updatedPreferences);
      logger.info(`Notification preferences updated for user: ${userId}`);
      
      return updatedPreferences;
    } catch (error) {
      logger.error('Failed to update notification preferences:', error);
      throw error;
    }
  }

  async sendTestNotification(userId: string, channel: string, message: string): Promise<void> {
    try {
      const notification: Notification = {
        id: this.generateId(),
        userId,
        type: 'TEST',
        title: 'Test Notification',
        message,
        data: { channel },
        read: false,
        timestamp: new Date()
      };

      await this.sendNotification(notification, [channel as NotificationChannel]);
      logger.info(`Test notification sent to user: ${userId} via ${channel}`);
    } catch (error) {
      logger.error('Failed to send test notification:', error);
      throw error;
    }
  }

  async getNotificationStats(userId: string): Promise<any> {
    try {
      const userNotifications = this.notifications.get(userId) || [];
      const userAlerts = this.alerts.get(userId) || [];
      
      const now = new Date();
      const last30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      
      const recent = userNotifications.filter(n => n.timestamp >= last30Days);
      
      return {
        total: userNotifications.length,
        unread: userNotifications.filter(n => !n.read).length,
        last30Days: recent.length,
        byType: this.groupBy(userNotifications, 'type'),
        alerts: {
          total: userAlerts.length,
          enabled: userAlerts.filter(a => a.enabled).length,
          triggered: userAlerts.filter(a => a.triggerCount > 0).length
        },
        channels: this.getChannelStats(userNotifications)
      };
    } catch (error) {
      logger.error('Failed to get notification stats:', error);
      throw error;
    }
  }

  async validateWebhookSecret(userId: string, secret: string): Promise<boolean> {
    try {
      const preferences = this.preferences.get(userId);
      return preferences?.webhook?.secret === secret;
    } catch (error) {
      logger.error('Failed to validate webhook secret:', error);
      return false;
    }
  }

  async processWebhookNotification(userId: string, payload: any): Promise<void> {
    try {
      const notification: Notification = {
        id: this.generateId(),
        userId,
        type: payload.type || 'WEBHOOK',
        title: payload.title || 'Webhook Notification',
        message: payload.message || 'Webhook notification received',
        data: payload.data || {},
        read: false,
        timestamp: new Date()
      };

      await this.addNotification(notification);
      logger.info(`Webhook notification processed for user: ${userId}`);
    } catch (error) {
      logger.error('Failed to process webhook notification:', error);
      throw error;
    }
  }

  private getDefaultPreferences(): NotificationPreferences {
    return {
      email: {
        enabled: true,
        frequency: 'IMMEDIATE'
      },
      sms: {
        enabled: false,
        frequency: 'IMMEDIATE'
      },
      push: {
        enabled: true,
        frequency: 'IMMEDIATE'
      },
      webhook: {
        enabled: false
      }
    };
  }

  private groupBy(array: any[], key: string): Record<string, number> {
    return array.reduce((result, item) => {
      const group = item[key];
      result[group] = (result[group] || 0) + 1;
      return result;
    }, {});
  }

  private getChannelStats(notifications: Notification[]): Record<string, number> {
    // This would track which channels were used for each notification
    // For now, return mock data
    return {
      EMAIL: Math.floor(notifications.length * 0.8),
      PUSH: Math.floor(notifications.length * 0.9),
      SMS: Math.floor(notifications.length * 0.2),
      WEBHOOK: Math.floor(notifications.length * 0.1)
    };
  }

export const notificationService = new NotificationService();