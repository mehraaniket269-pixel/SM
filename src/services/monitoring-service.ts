import { EventEmitter } from 'events';
import { logger } from '../utils/logger';
import { config } from '../config';
import os from 'os';
import { performance } from 'perf_hooks';

export interface SystemMetrics {
  timestamp: Date;
  cpu: {
    usage: number;
    loadAverage: number[];
  };
  memory: {
    used: number;
    free: number;
    total: number;
    usagePercent: number;
  };
  disk: {
    used: number;
    free: number;
    total: number;
    usagePercent: number;
  };
  network: {
    bytesIn: number;
    bytesOut: number;
  };
  processes: {
    active: number;
    total: number;
  };
}

export interface ApplicationMetrics {
  timestamp: Date;
  uptime: number;
  requestCount: number;
  errorCount: number;
  averageResponseTime: number;
  activeConnections: number;
  databaseConnections: number;
  cacheHitRate: number;
  queueSize: number;
}

export interface BlockchainMetrics {
  timestamp: Date;
  networkStatus: 'CONNECTED' | 'DISCONNECTED' | 'SYNCING';
  blockHeight: number;
  gasPrice: number;
  pendingTransactions: number;
  failedTransactions: number;
  contractCallsPerMinute: number;
}

export interface HealthCheck {
  service: string;
  status: 'HEALTHY' | 'DEGRADED' | 'UNHEALTHY';
  responseTime: number;
  lastCheck: Date;
  error?: string;
  details?: any;
}

export interface Alert {
  id: string;
  type: 'CRITICAL' | 'WARNING' | 'INFO';
  service: string;
  message: string;
  timestamp: Date;
  resolved: boolean;
  resolvedAt?: Date;
  metadata?: any;
}

export class MonitoringService extends EventEmitter {
  private systemMetrics: SystemMetrics[] = [];
  private applicationMetrics: ApplicationMetrics[] = [];
  private blockchainMetrics: BlockchainMetrics[] = [];
  private healthChecks: Map<string, HealthCheck> = new Map();
  private alerts: Map<string, Alert> = new Map();
  private monitoringInterval: NodeJS.Timeout | null = null;
  private requestCount = 0;
  private errorCount = 0;
  private responseTimes: number[] = [];

  constructor() {
    super();
    this.startMonitoring();
  }

  async getSystemHealth(): Promise<{
    overall: 'HEALTHY' | 'DEGRADED' | 'UNHEALTHY';
    services: HealthCheck[];
    metrics: {
      system: SystemMetrics;
      application: ApplicationMetrics;
      blockchain: BlockchainMetrics;
    };
  }> {
    try {
      const services = Array.from(this.healthChecks.values());
      const overall = this.calculateOverallHealth(services);
      
      const metrics = {
        system: await this.collectSystemMetrics(),
        application: await this.collectApplicationMetrics(),
        blockchain: await this.collectBlockchainMetrics()
      };

      return {
        overall,
        services,
        metrics
      };
    } catch (error) {
      logger.error('Failed to get system health:', error);
      throw error;
    }
  }

  async performHealthCheck(service: string, checkFunction: () => Promise<any>): Promise<HealthCheck> {
    const startTime = performance.now();
    
    try {
      const result = await Promise.race([
        checkFunction(),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Health check timeout')), 5000)
        )
      ]);

      const responseTime = performance.now() - startTime;
      
      const healthCheck: HealthCheck = {
        service,
        status: 'HEALTHY',
        responseTime,
        lastCheck: new Date(),
        details: result
      };

      this.healthChecks.set(service, healthCheck);
      return healthCheck;
    } catch (error) {
      const responseTime = performance.now() - startTime;
      
      const healthCheck: HealthCheck = {
        service,
        status: 'UNHEALTHY',
        responseTime,
        lastCheck: new Date(),
        error: error instanceof Error ? error.message : 'Unknown error'
      };

      this.healthChecks.set(service, healthCheck);
      
      // Create alert for unhealthy service
      await this.createAlert('CRITICAL', service, `Service ${service} is unhealthy: ${healthCheck.error}`);
      
      return healthCheck;
    }
  }

  async createAlert(type: Alert['type'], service: string, message: string, metadata?: any): Promise<string> {
    try {
      const alertId = `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      const alert: Alert = {
        id: alertId,
        type,
        service,
        message,
        timestamp: new Date(),
        resolved: false,
        metadata
      };

      this.alerts.set(alertId, alert);
      this.emit('alertCreated', alert);
      
      logger.warn(`Alert created: ${type} - ${service}: ${message}`);
      return alertId;
    } catch (error) {
      logger.error('Failed to create alert:', error);
      throw error;
    }
  }

  async resolveAlert(alertId: string): Promise<void> {
    try {
      const alert = this.alerts.get(alertId);
      if (!alert) {
        throw new Error('Alert not found');
      }

      alert.resolved = true;
      alert.resolvedAt = new Date();
      
      this.emit('alertResolved', alert);
      logger.info(`Alert resolved: ${alertId}`);
    } catch (error) {
      logger.error('Failed to resolve alert:', error);
      throw error;
    }
  }

  async getAlerts(resolved?: boolean): Promise<Alert[]> {
    try {
      const alerts = Array.from(this.alerts.values());
      
      if (resolved !== undefined) {
        return alerts.filter(alert => alert.resolved === resolved);
      }
      
      return alerts.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    } catch (error) {
      logger.error('Failed to get alerts:', error);
      throw error;
    }
  }

  async getMetricsHistory(type: 'system' | 'application' | 'blockchain', hours: number = 24): Promise<any[]> {
    try {
      const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
      
      switch (type) {
        case 'system':
          return this.systemMetrics.filter(m => m.timestamp >= cutoff);
        case 'application':
          return this.applicationMetrics.filter(m => m.timestamp >= cutoff);
        case 'blockchain':
          return this.blockchainMetrics.filter(m => m.timestamp >= cutoff);
        default:
          throw new Error('Invalid metrics type');
      }
    } catch (error) {
      logger.error('Failed to get metrics history:', error);
      throw error;
    }
  }

  recordRequest(responseTime: number, isError: boolean = false): void {
    this.requestCount++;
    this.responseTimes.push(responseTime);
    
    if (isError) {
      this.errorCount++;
    }

    // Keep only last 1000 response times for memory efficiency
    if (this.responseTimes.length > 1000) {
      this.responseTimes = this.responseTimes.slice(-1000);
    }
  }

  private startMonitoring(): void {
    // Collect metrics every 30 seconds
    this.monitoringInterval = setInterval(async () => {
      try {
        const systemMetrics = await this.collectSystemMetrics();
        const applicationMetrics = await this.collectApplicationMetrics();
        const blockchainMetrics = await this.collectBlockchainMetrics();

        this.systemMetrics.push(systemMetrics);
        this.applicationMetrics.push(applicationMetrics);
        this.blockchainMetrics.push(blockchainMetrics);

        // Keep only last 24 hours of metrics
        const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
        this.systemMetrics = this.systemMetrics.filter(m => m.timestamp >= cutoff);
        this.applicationMetrics = this.applicationMetrics.filter(m => m.timestamp >= cutoff);
        this.blockchainMetrics = this.blockchainMetrics.filter(m => m.timestamp >= cutoff);

        // Check for threshold violations
        await this.checkThresholds(systemMetrics, applicationMetrics, blockchainMetrics);

        // Perform health checks
        await this.performAllHealthChecks();
      } catch (error) {
        logger.error('Error during monitoring cycle:', error);
      }
    }, 30000);

    logger.info('System monitoring started');
  }

  private async collectSystemMetrics(): Promise<SystemMetrics> {
    const cpus = os.cpus();
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;

    // Mock disk usage (in a real implementation, use a library like 'node-disk-info')
    const totalDisk = 1000 * 1024 * 1024 * 1024; // 1TB
    const usedDisk = totalDisk * 0.3; // 30% used
    const freeDisk = totalDisk - usedDisk;

    return {
      timestamp: new Date(),
      cpu: {
        usage: this.calculateCPUUsage(),
        loadAverage: os.loadavg()
      },
      memory: {
        used: usedMem,
        free: freeMem,
        total: totalMem,
        usagePercent: (usedMem / totalMem) * 100
      },
      disk: {
        used: usedDisk,
        free: freeDisk,
        total: totalDisk,
        usagePercent: (usedDisk / totalDisk) * 100
      },
      network: {
        bytesIn: 0, // Mock values
        bytesOut: 0
      },
      processes: {
        active: 0, // Mock values
        total: 0
      }
    };
  }

  private async collectApplicationMetrics(): Promise<ApplicationMetrics> {
    const averageResponseTime = this.responseTimes.length > 0 
      ? this.responseTimes.reduce((sum, time) => sum + time, 0) / this.responseTimes.length
      : 0;

    return {
      timestamp: new Date(),
      uptime: process.uptime(),
      requestCount: this.requestCount,
      errorCount: this.errorCount,
      averageResponseTime,
      activeConnections: 0, // Mock value
      databaseConnections: 0, // Mock value
      cacheHitRate: 0.95, // Mock 95% hit rate
      queueSize: 0 // Mock value
    };
  }

  private async collectBlockchainMetrics(): Promise<BlockchainMetrics> {
    // Mock blockchain metrics
    // In a real implementation, connect to blockchain node
    return {
      timestamp: new Date(),
      networkStatus: 'CONNECTED',
      blockHeight: Math.floor(Math.random() * 1000000) + 18000000,
      gasPrice: Math.floor(Math.random() * 50) + 20,
      pendingTransactions: Math.floor(Math.random() * 100),
      failedTransactions: Math.floor(Math.random() * 5),
      contractCallsPerMinute: Math.floor(Math.random() * 50) + 10
    };
  }

  private calculateCPUUsage(): number {
    // Simplified CPU usage calculation
    // In a real implementation, use proper CPU monitoring
    return Math.random() * 100;
  }

  private calculateOverallHealth(services: HealthCheck[]): 'HEALTHY' | 'DEGRADED' | 'UNHEALTHY' {
    if (services.length === 0) return 'HEALTHY';

    const unhealthyCount = services.filter(s => s.status === 'UNHEALTHY').length;
    const degradedCount = services.filter(s => s.status === 'DEGRADED').length;

    if (unhealthyCount > 0) return 'UNHEALTHY';
    if (degradedCount > 0) return 'DEGRADED';
    return 'HEALTHY';
  }

  private async checkThresholds(
    systemMetrics: SystemMetrics,
    applicationMetrics: ApplicationMetrics,
    blockchainMetrics: BlockchainMetrics
  ): Promise<void> {
    // CPU threshold
    if (systemMetrics.cpu.usage > 80) {
      await this.createAlert('WARNING', 'system', `High CPU usage: ${systemMetrics.cpu.usage.toFixed(2)}%`);
    }

    // Memory threshold
    if (systemMetrics.memory.usagePercent > 85) {
      await this.createAlert('WARNING', 'system', `High memory usage: ${systemMetrics.memory.usagePercent.toFixed(2)}%`);
    }

    // Disk threshold
    if (systemMetrics.disk.usagePercent > 90) {
      await this.createAlert('CRITICAL', 'system', `High disk usage: ${systemMetrics.disk.usagePercent.toFixed(2)}%`);
    }

    // Error rate threshold
    const errorRate = applicationMetrics.requestCount > 0 
      ? (applicationMetrics.errorCount / applicationMetrics.requestCount) * 100 
      : 0;
    
    if (errorRate > 5) {
      await this.createAlert('WARNING', 'application', `High error rate: ${errorRate.toFixed(2)}%`);
    }

    // Response time threshold
    if (applicationMetrics.averageResponseTime > 1000) {
      await this.createAlert('WARNING', 'application', `High response time: ${applicationMetrics.averageResponseTime.toFixed(2)}ms`);
    }

    // Blockchain connectivity
    if (blockchainMetrics.networkStatus !== 'CONNECTED') {
      await this.createAlert('CRITICAL', 'blockchain', `Blockchain network disconnected: ${blockchainMetrics.networkStatus}`);
    }
  }

  private async performAllHealthChecks(): Promise<void> {
    const services = [
      'database',
      'redis',
      'blockchain',
      'ai-service',
      'external-api'
    ];

    for (const service of services) {
      await this.performHealthCheck(service, () => this.mockHealthCheck(service));
    }
  }

  private async mockHealthCheck(service: string): Promise<any> {
    // Mock health check implementation
    // In a real implementation, perform actual service checks
    const isHealthy = Math.random() > 0.05; // 95% success rate
    
    if (!isHealthy) {
      throw new Error(`${service} health check failed`);
    }

    return { status: 'ok', service };
  }

  stop(): void {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
      logger.info('System monitoring stopped');
    }
  }
}

  async getSystemHealth(): Promise<any> {
    try {
      const services = await this.getServiceStatus();
      const blockchain = await this.getBlockchainStatus();
      const resources = await this.getResourceUsage('5m');
      
      const healthyServices = services.filter((s: any) => s.status === 'healthy').length;
      const totalServices = services.length;
      const healthPercentage = (healthyServices / totalServices) * 100;
      
      let overallStatus = 'healthy';
      if (healthPercentage < 50) {
        overallStatus = 'unhealthy';
      } else if (healthPercentage < 90) {
        overallStatus = 'degraded';
      }
      
      return {
        status: overallStatus,
        timestamp: new Date(),
        services: {
          total: totalServices,
          healthy: healthyServices,
          unhealthy: totalServices - healthyServices
        },
        blockchain: {
          connected: blockchain.connected,
          blockHeight: blockchain.blockHeight,
          networkId: blockchain.networkId
        },
        resources: {
          cpu: resources.cpu.current,
          memory: resources.memory.current,
          disk: resources.disk.current
        },
        uptime: process.uptime(),
        version: '1.0.0'
      };
    } catch (error) {
      logger.error('Failed to get system health:', error);
      return {
        status: 'unhealthy',
        timestamp: new Date(),
        error: 'Health check failed'
      };
    }
  }

  async getSystemMetrics(period: string): Promise<any> {
    try {
      const now = new Date();
      const periodMs = this.parsePeriod(period);
      const startTime = new Date(now.getTime() - periodMs);
      
      // Generate mock time series data
      const dataPoints = Math.min(100, Math.floor(periodMs / (60 * 1000))); // Max 100 points
      const interval = periodMs / dataPoints;
      
      const metrics = {
        cpu: Array.from({ length: dataPoints }, (_, i) => ({
          timestamp: new Date(startTime.getTime() + i * interval),
          value: 20 + Math.random() * 60 // 20-80% CPU usage
        })),
        memory: Array.from({ length: dataPoints }, (_, i) => ({
          timestamp: new Date(startTime.getTime() + i * interval),
          value: 40 + Math.random() * 40 // 40-80% memory usage
        })),
        disk: Array.from({ length: dataPoints }, (_, i) => ({
          timestamp: new Date(startTime.getTime() + i * interval),
          value: 30 + Math.random() * 20 // 30-50% disk usage
        })),
        network: {
          inbound: Array.from({ length: dataPoints }, (_, i) => ({
            timestamp: new Date(startTime.getTime() + i * interval),
            value: Math.random() * 1000 // MB/s
          })),
          outbound: Array.from({ length: dataPoints }, (_, i) => ({
            timestamp: new Date(startTime.getTime() + i * interval),
            value: Math.random() * 500 // MB/s
          }))
        }
      };
      
      return {
        period,
        startTime,
        endTime: now,
        metrics
      };
    } catch (error) {
      logger.error('Failed to get system metrics:', error);
      throw error;
    }
  }

  async getServiceStatus(): Promise<any[]> {
    try {
      const services = [
        { name: 'API Server', status: 'healthy', uptime: '99.9%', responseTime: 45 },
        { name: 'Database', status: 'healthy', uptime: '99.8%', responseTime: 12 },
        { name: 'Redis Cache', status: 'healthy', uptime: '99.9%', responseTime: 3 },
        { name: 'Trading Engine', status: 'healthy', uptime: '99.7%', responseTime: 23 },
        { name: 'Market Data Service', status: 'degraded', uptime: '98.5%', responseTime: 156 },
        { name: 'Notification Service', status: 'healthy', uptime: '99.6%', responseTime: 67 },
        { name: 'Compliance Service', status: 'healthy', uptime: '99.4%', responseTime: 89 }
      ];
      
      return services.map(service => ({
        ...service,
        lastChecked: new Date(),
        healthScore: service.status === 'healthy' ? 100 : 
                    service.status === 'degraded' ? 75 : 25
      }));
    } catch (error) {
      logger.error('Failed to get service status:', error);
      throw error;
    }
  }

  async getBlockchainStatus(): Promise<any> {
    try {
      return {
        connected: true,
        networkId: 1, // Mainnet
        blockHeight: 18500000 + Math.floor(Math.random() * 1000),
        gasPrice: 20 + Math.random() * 30, // Gwei
        peerCount: 25 + Math.floor(Math.random() * 10),
        syncStatus: 'synced',
        lastBlockTime: new Date(Date.now() - Math.random() * 15000), // Last 15 seconds
        contractsDeployed: {
          bondNFT: '0x1234...5678',
          fractionalBond: '0x2345...6789',
          ammPool: '0x3456...7890',
          couponDistributor: '0x4567...8901'
        },
        transactionPool: {
          pending: Math.floor(Math.random() * 100),
          queued: Math.floor(Math.random() * 50)
        }
      };
    } catch (error) {
      logger.error('Failed to get blockchain status:', error);
      return {
        connected: false,
        error: 'Failed to connect to blockchain'
      };
    }
  }

  async getPerformanceMetrics(service?: string, period: string = '1h'): Promise<any> {
    try {
      const now = new Date();
      const periodMs = this.parsePeriod(period);
      const startTime = new Date(now.getTime() - periodMs);
      
      return {
        service: service || 'all',
        period,
        startTime,
        endTime: now,
        metrics: {
          responseTime: {
            avg: 45 + Math.random() * 50,
            p50: 35 + Math.random() * 30,
            p95: 80 + Math.random() * 100,
            p99: 150 + Math.random() * 200
          },
          throughput: {
            requestsPerSecond: 100 + Math.random() * 200,
            transactionsPerSecond: 10 + Math.random() * 20
          },
          errorRate: {
            percentage: Math.random() * 2, // 0-2% error rate
            count: Math.floor(Math.random() * 100)
          },
          availability: {
            percentage: 99.5 + Math.random() * 0.5,
            downtime: Math.random() * 300 // seconds
          }
        }
      };
    } catch (error) {
      logger.error('Failed to get performance metrics:', error);
      throw error;
    }
  }

  async getErrorLogs(filters: any): Promise<any> {
    try {
      const errors = Array.from({ length: 200 }, (_, i) => ({
        id: `error_${i + 1}`,
        timestamp: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000),
        level: ['ERROR', 'WARN', 'FATAL'][Math.floor(Math.random() * 3)],
        service: ['API', 'Trading', 'Database', 'Blockchain'][Math.floor(Math.random() * 4)],
        message: `Error message ${i + 1}`,
        stack: `Stack trace for error ${i + 1}`,
        userId: Math.random() > 0.5 ? `user_${Math.floor(Math.random() * 1000)}` : null,
        requestId: `req_${Math.random().toString(36).substr(2, 9)}`
      }));

      // Apply filters
      let filtered = errors;
      if (filters.level) {
        filtered = filtered.filter(e => e.level === filters.level);
      }
      if (filters.service) {
        filtered = filtered.filter(e => e.service === filters.service);
      }
      if (filters.startDate) {
        filtered = filtered.filter(e => e.timestamp >= filters.startDate);
      }
      if (filters.endDate) {
        filtered = filtered.filter(e => e.timestamp <= filters.endDate);
      }

      // Pagination
      const startIndex = (filters.page - 1) * filters.limit;
      const endIndex = startIndex + filters.limit;
      const paginatedErrors = filtered.slice(startIndex, endIndex);

      return {
        errors: paginatedErrors,
        pagination: {
          page: filters.page,
          limit: filters.limit,
          total: filtered.length,
          totalPages: Math.ceil(filtered.length / filters.limit)
        }
      };
    } catch (error) {
      logger.error('Failed to get error logs:', error);
      throw error;
    }
  }

  async getAlerts(filters: any): Promise<any> {
    try {
      const alerts = Array.from({ length: 50 }, (_, i) => ({
        id: `alert_${i + 1}`,
        type: ['CPU_HIGH', 'MEMORY_HIGH', 'DISK_FULL', 'SERVICE_DOWN', 'ERROR_RATE_HIGH'][Math.floor(Math.random() * 5)],
        severity: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'][Math.floor(Math.random() * 4)],
        status: ['OPEN', 'ACKNOWLEDGED', 'RESOLVED'][Math.floor(Math.random() * 3)],
        message: `Alert message ${i + 1}`,
        service: ['API', 'Trading', 'Database', 'Blockchain'][Math.floor(Math.random() * 4)],
        createdAt: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000),
        acknowledgedBy: Math.random() > 0.5 ? `admin_${Math.floor(Math.random() * 5)}` : null,
        resolvedAt: Math.random() > 0.7 ? new Date() : null
      }));

      // Apply filters
      let filtered = alerts;
      if (filters.status) {
        filtered = filtered.filter(a => a.status === filters.status);
      }
      if (filters.severity) {
        filtered = filtered.filter(a => a.severity === filters.severity);
      }

      // Pagination
      const startIndex = (filters.page - 1) * filters.limit;
      const endIndex = startIndex + filters.limit;
      const paginatedAlerts = filtered.slice(startIndex, endIndex);

      return {
        alerts: paginatedAlerts,
        pagination: {
          page: filters.page,
          limit: filters.limit,
          total: filtered.length,
          totalPages: Math.ceil(filtered.length / filters.limit)
        }
      };
    } catch (error) {
      logger.error('Failed to get alerts:', error);
      throw error;
    }
  }

  async acknowledgeAlert(alertId: string, userId?: string, notes?: string): Promise<any> {
    try {
      const alert = {
        id: alertId,
        status: 'ACKNOWLEDGED',
        acknowledgedBy: userId,
        acknowledgedAt: new Date(),
        notes
      };

      logger.info(`Alert ${alertId} acknowledged by ${userId}`);
      return alert;
    } catch (error) {
      logger.error('Failed to acknowledge alert:', error);
      throw error;
    }
  }

  async getUptimeStats(service?: string, period: string = '30d'): Promise<any> {
    try {
      const now = new Date();
      const periodMs = this.parsePeriod(period);
      const days = Math.floor(periodMs / (24 * 60 * 60 * 1000));
      
      const dailyUptime = Array.from({ length: days }, (_, i) => ({
        date: new Date(now.getTime() - (days - i - 1) * 24 * 60 * 60 * 1000),
        uptime: 95 + Math.random() * 5, // 95-100% uptime
        downtime: Math.random() * 60 // 0-60 minutes downtime
      }));

      const totalUptime = dailyUptime.reduce((sum, day) => sum + day.uptime, 0) / days;
      const totalDowntime = dailyUptime.reduce((sum, day) => sum + day.downtime, 0);

      return {
        service: service || 'all',
        period,
        overallUptime: totalUptime,
        totalDowntime,
        dailyStats: dailyUptime,
        incidents: Math.floor(Math.random() * 5),
        mttr: 15 + Math.random() * 30, // Mean time to recovery in minutes
        mtbf: 720 + Math.random() * 480 // Mean time between failures in hours
      };
    } catch (error) {
      logger.error('Failed to get uptime stats:', error);
      throw error;
    }
  }

  async getResourceUsage(period: string = '1h'): Promise<any> {
    try {
      return {
        cpu: {
          current: 35 + Math.random() * 30,
          average: 40 + Math.random() * 20,
          peak: 60 + Math.random() * 30,
          cores: 8
        },
        memory: {
          current: 45 + Math.random() * 25,
          average: 50 + Math.random() * 20,
          peak: 70 + Math.random() * 20,
          total: 32 // GB
        },
        disk: {
          current: 35 + Math.random() * 15,
          average: 40 + Math.random() * 10,
          peak: 55 + Math.random() * 15,
          total: 1000 // GB
        },
        network: {
          inbound: Math.random() * 100, // Mbps
          outbound: Math.random() * 50, // Mbps
          connections: 100 + Math.floor(Math.random() * 200)
        }
      };
    } catch (error) {
      logger.error('Failed to get resource usage:', error);
      throw error;
    }
  }

  async getDatabaseMetrics(): Promise<any> {
    try {
      return {
        connections: {
          active: 15 + Math.floor(Math.random() * 10),
          idle: 5 + Math.floor(Math.random() * 5),
          max: 100
        },
        queries: {
          perSecond: 50 + Math.random() * 100,
          slowQueries: Math.floor(Math.random() * 5),
          averageTime: 10 + Math.random() * 20 // ms
        },
        storage: {
          size: 500 + Math.random() * 200, // GB
          growth: Math.random() * 10, // GB per day
          indexSize: 50 + Math.random() * 20 // GB
        },
        replication: {
          lag: Math.random() * 100, // ms
          status: 'healthy'
        },
        locks: {
          waiting: Math.floor(Math.random() * 3),
          deadlocks: Math.floor(Math.random() * 2)
        }
      };
    } catch (error) {
      logger.error('Failed to get database metrics:', error);
      throw error;
    }
  }

  async getAPIMetrics(period: string = '1h'): Promise<any> {
    try {
      const endpoints = [
        '/api/bonds',
        '/api/trading/orders',
        '/api/portfolio',
        '/api/market-data',
        '/api/auth/login'
      ];

      return {
        period,
        overview: {
          totalRequests: 10000 + Math.floor(Math.random() * 5000),
          successRate: 98 + Math.random() * 2,
          averageResponseTime: 45 + Math.random() * 30,
          errorsCount: Math.floor(Math.random() * 100)
        },
        endpoints: endpoints.map(endpoint => ({
          path: endpoint,
          requests: Math.floor(Math.random() * 2000),
          averageResponseTime: 20 + Math.random() * 80,
          errorRate: Math.random() * 3,
          p95ResponseTime: 50 + Math.random() * 100
        })),
        statusCodes: {
          '200': 8500 + Math.floor(Math.random() * 1000),
          '400': Math.floor(Math.random() * 50),
          '401': Math.floor(Math.random() * 30),
          '404': Math.floor(Math.random() * 20),
          '500': Math.floor(Math.random() * 10)
        },
        rateLimiting: {
          requestsBlocked: Math.floor(Math.random() * 100),
          topBlockedIPs: ['192.168.1.100', '10.0.0.50']
        }
      };
    } catch (error) {
      logger.error('Failed to get API metrics:', error);
      throw error;
    }
  }

  async createCustomAlert(config: any): Promise<any> {
    try {
      const alert = {
        id: `custom_alert_${Date.now()}`,
        ...config,
        status: 'ACTIVE',
        createdAt: new Date()
      };

      logger.info(`Custom alert created: ${alert.id}`);
      return alert;
    } catch (error) {
      logger.error('Failed to create custom alert:', error);
      throw error;
    }
  }

  async getSystemDependencies(): Promise<any> {
    try {
      return {
        external: [
          { name: 'Ethereum Network', status: 'healthy', responseTime: 200 },
          { name: 'Price Feed API', status: 'healthy', responseTime: 150 },
          { name: 'KYC Provider', status: 'degraded', responseTime: 800 },
          { name: 'Email Service', status: 'healthy', responseTime: 300 }
        ],
        internal: [
          { name: 'Database', status: 'healthy', responseTime: 10 },
          { name: 'Redis Cache', status: 'healthy', responseTime: 2 },
          { name: 'Message Queue', status: 'healthy', responseTime: 5 }
        ],
        lastChecked: new Date()
      };
    } catch (error) {
      logger.error('Failed to get system dependencies:', error);
      throw error;
    }
  }

  async runHealthCheck(service?: string): Promise<any> {
    try {
      const checks = service ? [service] : ['api', 'database', 'redis', 'blockchain'];
      
      const results = checks.map(check => ({
        service: check,
        status: Math.random() > 0.1 ? 'healthy' : 'unhealthy',
        responseTime: Math.random() * 100,
        timestamp: new Date(),
        details: `Health check for ${check} service`
      }));

      return {
        overall: results.every(r => r.status === 'healthy') ? 'healthy' : 'unhealthy',
        checks: results,
        timestamp: new Date()
      };
    } catch (error) {
      logger.error('Failed to run health check:', error);
      throw error;
    }
  }

  async getMonitoringDashboard(): Promise<any> {
    try {
      const health = await this.getSystemHealth();
      const services = await this.getServiceStatus();
      const resources = await this.getResourceUsage();
      const blockchain = await this.getBlockchainStatus();

      return {
        systemHealth: health,
        services: services.slice(0, 5), // Top 5 services
        resources,
        blockchain: {
          connected: blockchain.connected,
          blockHeight: blockchain.blockHeight,
          gasPrice: blockchain.gasPrice
        },
        alerts: {
          critical: 1,
          high: 3,
          medium: 8,
          low: 12
        },
        performance: {
          responseTime: 45,
          throughput: 150,
          errorRate: 0.5
        },
        lastUpdated: new Date()
      };
    } catch (error) {
      logger.error('Failed to get monitoring dashboard:', error);
      throw error;
    }
  }

  private parsePeriod(period: string): number {
    const unit = period.slice(-1);
    const value = parseInt(period.slice(0, -1));
    
    switch (unit) {
      case 'm': return value * 60 * 1000;
      case 'h': return value * 60 * 60 * 1000;
      case 'd': return value * 24 * 60 * 60 * 1000;
      default: return 60 * 60 * 1000; // Default to 1 hour
    }
  }

export const monitoringService = new MonitoringService();