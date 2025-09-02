import { logger } from '../utils/logger';

export interface SystemHealth {
  status: 'healthy' | 'degraded' | 'unhealthy';
  timestamp: Date;
  services: any;
  blockchain: any;
  resources: any;
  uptime: number;
  version: string;
}

export class MonitoringService {
  async getSystemHealth(): Promise<SystemHealth> {
    try {
      const services = await this.getServiceStatus();
      const blockchain = await this.getBlockchainStatus();
      const resources = await this.getResourceUsage('5m');
      
      const healthyServices = services.filter((s: any) => s.status === 'healthy').length;
      const totalServices = services.length;
      const healthPercentage = (healthyServices / totalServices) * 100;
      
      let overallStatus: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';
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
        services: {},
        blockchain: {},
        resources: {},
        uptime: 0,
        version: '1.0.0'
      };
    }
  }

  async getServiceStatus(): Promise<any[]> {
    try {
      const services = [
        { name: 'API Server', status: 'healthy', uptime: '99.9%', responseTime: 45 },
        { name: 'Database', status: 'healthy', uptime: '99.8%', responseTime: 12 },
        { name: 'Redis Cache', status: 'healthy', uptime: '99.9%', responseTime: 3 },
        { name: 'Trading Engine', status: 'healthy', uptime: '99.7%', responseTime: 23 },
        { name: 'Market Data Service', status: 'degraded', uptime: '98.5%', responseTime: 156 }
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
        networkId: 1,
        blockHeight: 18500000 + Math.floor(Math.random() * 1000),
        gasPrice: 20 + Math.random() * 30,
        peerCount: 25 + Math.floor(Math.random() * 10),
        syncStatus: 'synced',
        lastBlockTime: new Date(Date.now() - Math.random() * 15000)
      };
    } catch (error) {
      logger.error('Failed to get blockchain status:', error);
      return {
        connected: false,
        error: 'Failed to connect to blockchain'
      };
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
          total: 32
        },
        disk: {
          current: 35 + Math.random() * 15,
          average: 40 + Math.random() * 10,
          peak: 55 + Math.random() * 15,
          total: 1000
        }
      };
    } catch (error) {
      logger.error('Failed to get resource usage:', error);
      throw error;
    }
  }

  async getSystemMetrics(period: string): Promise<any> {
    return {
      period,
      metrics: {
        cpu: [{ timestamp: new Date(), value: 45 }],
        memory: [{ timestamp: new Date(), value: 60 }],
        disk: [{ timestamp: new Date(), value: 35 }]
      }
    };
  }

  async getMonitoringDashboard(): Promise<any> {
    try {
      const health = await this.getSystemHealth();
      const services = await this.getServiceStatus();
      const resources = await this.getResourceUsage();
      const blockchain = await this.getBlockchainStatus();

      return {
        systemHealth: health,
        services: services.slice(0, 5),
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
}

export const monitoringService = new MonitoringService();