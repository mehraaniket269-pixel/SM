import { logger } from '../utils/logger';
import { kycService } from './kyc-service';
import { complianceService } from './compliance-service';
import { monitoringService } from './monitoring-service';
import { marketDataService } from './market-data-service';
import { portfolioService } from './portfolio-service';

export interface AdminUser {
  id: string;
  email: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'COMPLIANCE_OFFICER' | 'SUPPORT';
  permissions: string[];
  createdAt: Date;
  lastLoginAt?: Date;
  isActive: boolean;
}

export interface SystemConfiguration {
  trading: {
    maxOrderSize: number;
    minOrderSize: number;
    tradingHours: {
      start: string;
      end: string;
      timezone: string;
    };
    maintenanceMode: boolean;
  };
  risk: {
    maxPositionSize: number;
    maxDailyVolume: number;
    impermanentLossThreshold: number;
    volatilityThreshold: number;
  };
  compliance: {
    kycRequired: boolean;
    amlScreeningEnabled: boolean;
    transactionReportingThreshold: number;
    suspiciousActivityThreshold: number;
  };
  fees: {
    tradingFee: number;
    withdrawalFee: number;
    ammFee: number;
    liquidityProviderFee: number;
  };
}

export interface UserManagement {
  totalUsers: number;
  activeUsers: number;
  verifiedUsers: number;
  suspendedUsers: number;
  newUsersToday: number;
  kycPendingUsers: number;
}

export interface TradingStatistics {
  totalVolume24h: number;
  totalTrades24h: number;
  averageTradeSize: number;
  topTradingPairs: Array<{
    bondId: string;
    volume: number;
    trades: number;
  }>;
  liquidityMetrics: {
    totalLiquidity: number;
    averageSpread: number;
    liquidityProviders: number;
  };
}

export class AdminService {
  private adminUsers: Map<string, AdminUser> = new Map();
  private systemConfig: SystemConfiguration;

  constructor() {
    this.systemConfig = this.getDefaultConfiguration();
    this.initializeDefaultAdmins();
  }

  async getDashboardData(): Promise<{
    systemHealth: any;
    userManagement: UserManagement;
    tradingStatistics: TradingStatistics;
    complianceOverview: any;
    recentAlerts: any[];
  }> {
    try {
      const [
        systemHealth,
        userManagement,
        tradingStatistics,
        complianceOverview,
        recentAlerts
      ] = await Promise.all([
        monitoringService.getSystemHealth(),
        this.getUserManagementStats(),
        this.getTradingStatistics(),
        this.getComplianceOverview(),
        monitoringService.getAlerts(false) // Get unresolved alerts
      ]);

      return {
        systemHealth,
        userManagement,
        tradingStatistics,
        complianceOverview,
        recentAlerts: recentAlerts.slice(0, 10) // Latest 10 alerts
      };
    } catch (error) {
      logger.error('Failed to get dashboard data:', error);
      throw error;
    }
  }

  async getUserManagementStats(): Promise<UserManagement> {
    try {
      const kycStats = await kycService.getKYCStatistics();
      
      // Mock user statistics (in reality, fetch from user database)
      return {
        totalUsers: kycStats.total,
        activeUsers: Math.floor(kycStats.total * 0.8),
        verifiedUsers: kycStats.verified,
        suspendedUsers: Math.floor(kycStats.total * 0.02),
        newUsersToday: Math.floor(Math.random() * 50),
        kycPendingUsers: kycStats.pending
      };
    } catch (error) {
      logger.error('Failed to get user management stats:', error);
      throw error;
    }
  }

  async getTradingStatistics(): Promise<TradingStatistics> {
    try {
      const marketSummary = await marketDataService.getAllMarketData();
      
      // Calculate trading statistics
      const totalVolume24h = marketSummary.reduce((sum, data) => sum + data.volume, 0);
      const totalTrades24h = marketSummary.length * Math.floor(Math.random() * 100); // Mock
      const averageTradeSize = totalTrades24h > 0 ? totalVolume24h / totalTrades24h : 0;

      const topTradingPairs = marketSummary
        .sort((a, b) => b.volume - a.volume)
        .slice(0, 5)
        .map(data => ({
          bondId: data.bondId,
          volume: data.volume,
          trades: Math.floor(Math.random() * 100)
        }));

      return {
        totalVolume24h,
        totalTrades24h,
        averageTradeSize,
        topTradingPairs,
        liquidityMetrics: {
          totalLiquidity: totalVolume24h * 2, // Mock
          averageSpread: 0.25, // Mock 25 bps
          liquidityProviders: Math.floor(Math.random() * 100) + 50
        }
      };
    } catch (error) {
      logger.error('Failed to get trading statistics:', error);
      throw error;
    }
  }

  async getComplianceOverview(): Promise<any> {
    try {
      const complianceStats = await complianceService.getComplianceStatistics();
      const kycStats = await kycService.getKYCStatistics();

      return {
        kyc: kycStats,
        compliance: complianceStats,
        riskAlerts: complianceStats.suspiciousActivities.open,
        pendingReports: complianceStats.reports.pending
      };
    } catch (error) {
      logger.error('Failed to get compliance overview:', error);
      throw error;
    }
  }

  async getSystemConfiguration(): Promise<SystemConfiguration> {
    return this.systemConfig;
  }

  async updateSystemConfiguration(updates: Partial<SystemConfiguration>): Promise<void> {
    try {
      this.systemConfig = { ...this.systemConfig, ...updates };
      
      // In a real implementation, persist to database
      logger.info('System configuration updated');
    } catch (error) {
      logger.error('Failed to update system configuration:', error);
      throw error;
    }
  }

  async createAdminUser(userData: Omit<AdminUser, 'id' | 'createdAt' | 'isActive'>): Promise<string> {
    try {
      const adminId = `admin_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      const adminUser: AdminUser = {
        id: adminId,
        ...userData,
        createdAt: new Date(),
        isActive: true
      };

      this.adminUsers.set(adminId, adminUser);
      
      logger.info(`Admin user created: ${adminId}`);
      return adminId;
    } catch (error) {
      logger.error('Failed to create admin user:', error);
      throw error;
    }
  }

  async updateAdminUser(adminId: string, updates: Partial<AdminUser>): Promise<void> {
    try {
      const adminUser = this.adminUsers.get(adminId);
      if (!adminUser) {
        throw new Error('Admin user not found');
      }

      const updatedUser = { ...adminUser, ...updates };
      this.adminUsers.set(adminId, updatedUser);
      
      logger.info(`Admin user updated: ${adminId}`);
    } catch (error) {
      logger.error('Failed to update admin user:', error);
      throw error;
    }
  }

  async getAdminUsers(): Promise<AdminUser[]> {
    return Array.from(this.adminUsers.values());
  }

  async suspendUser(userId: string, reason: string, adminId: string): Promise<void> {
    try {
      // In a real implementation, update user status in database
      logger.info(`User suspended: ${userId} by admin ${adminId}. Reason: ${reason}`);
    } catch (error) {
      logger.error('Failed to suspend user:', error);
      throw error;
    }
  }

  async unsuspendUser(userId: string, adminId: string): Promise<void> {
    try {
      // In a real implementation, update user status in database
      logger.info(`User unsuspended: ${userId} by admin ${adminId}`);
    } catch (error) {
      logger.error('Failed to unsuspend user:', error);
      throw error;
    }
  }

  async enableMaintenanceMode(adminId: string, reason: string): Promise<void> {
    try {
      this.systemConfig.trading.maintenanceMode = true;
      
      // Create system-wide alert
      await monitoringService.createAlert(
        'INFO',
        'system',
        `Maintenance mode enabled by admin ${adminId}: ${reason}`
      );
      
      logger.info(`Maintenance mode enabled by admin ${adminId}`);
    } catch (error) {
      logger.error('Failed to enable maintenance mode:', error);
      throw error;
    }
  }

  async disableMaintenanceMode(adminId: string): Promise<void> {
    try {
      this.systemConfig.trading.maintenanceMode = false;
      
      await monitoringService.createAlert(
        'INFO',
        'system',
        `Maintenance mode disabled by admin ${adminId}`
      );
      
      logger.info(`Maintenance mode disabled by admin ${adminId}`);
    } catch (error) {
      logger.error('Failed to disable maintenance mode:', error);
      throw error;
    }
  }

  async generateSystemReport(reportType: 'DAILY' | 'WEEKLY' | 'MONTHLY', adminId: string): Promise<any> {
    try {
      const endDate = new Date();
      let startDate: Date;
      
      switch (reportType) {
        case 'DAILY':
          startDate = new Date(endDate.getTime() - 24 * 60 * 60 * 1000);
          break;
        case 'WEEKLY':
          startDate = new Date(endDate.getTime() - 7 * 24 * 60 * 60 * 1000);
          break;
        case 'MONTHLY':
          startDate = new Date(endDate.getTime() - 30 * 24 * 60 * 60 * 1000);
          break;
      }

      const report = {
        reportType,
        period: { startDate, endDate },
        generatedBy: adminId,
        generatedAt: new Date(),
        data: {
          systemHealth: await monitoringService.getSystemHealth(),
          userStats: await this.getUserManagementStats(),
          tradingStats: await this.getTradingStatistics(),
          complianceStats: await complianceService.getComplianceStatistics(),
          alerts: await monitoringService.getAlerts(),
          systemMetrics: await monitoringService.getMetricsHistory('system', 24)
        }
      };

      logger.info(`System report generated: ${reportType} by admin ${adminId}`);
      return report;
    } catch (error) {
      logger.error('Failed to generate system report:', error);
      throw error;
    }
  }

  async getAuditLog(startDate: Date, endDate: Date): Promise<any[]> {
    try {
      // In a real implementation, fetch from audit log database
      const mockAuditLog = [
        {
          id: 'audit_1',
          timestamp: new Date(),
          userId: 'admin_1',
          action: 'USER_SUSPENDED',
          details: { targetUserId: 'user_123', reason: 'Suspicious activity' },
          ipAddress: '192.168.1.1'
        },
        {
          id: 'audit_2',
          timestamp: new Date(),
          userId: 'admin_1',
          action: 'CONFIG_UPDATED',
          details: { field: 'trading.maxOrderSize', oldValue: 100000, newValue: 150000 },
          ipAddress: '192.168.1.1'
        }
      ];

      return mockAuditLog.filter(log => 
        log.timestamp >= startDate && log.timestamp <= endDate
      );
    } catch (error) {
      logger.error('Failed to get audit log:', error);
      throw error;
    }
  }

  private getDefaultConfiguration(): SystemConfiguration {
    return {
      trading: {
        maxOrderSize: 1000000,
        minOrderSize: 1,
        tradingHours: {
          start: '09:00',
          end: '17:00',
          timezone: 'UTC'
        },
        maintenanceMode: false
      },
      risk: {
        maxPositionSize: 0.1,
        maxDailyVolume: 10000000,
        impermanentLossThreshold: 0.05,
        volatilityThreshold: 0.2
      },
      compliance: {
        kycRequired: true,
        amlScreeningEnabled: true,
        transactionReportingThreshold: 10000,
        suspiciousActivityThreshold: 50000
      },
      fees: {
        tradingFee: 0.001,
        withdrawalFee: 0.002,
        ammFee: 0.003,
        liquidityProviderFee: 0.0005
      }
    };
  }

  private initializeDefaultAdmins(): void {
    const superAdmin: AdminUser = {
      id: 'admin_super',
      email: 'admin@bondflowpro.com',
      role: 'SUPER_ADMIN',
      permissions: ['*'], // All permissions
      createdAt: new Date(),
      isActive: true
    };

    this.adminUsers.set(superAdmin.id, superAdmin);
    logger.info('Default admin users initialized');
  }
}

export const adminService = new AdminService();