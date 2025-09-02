import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { app } from '../../src/index';
import { performance } from 'perf_hooks';

interface LoadTestResult {
  totalRequests: number;
  successfulRequests: number;
  failedRequests: number;
  averageResponseTime: number;
  minResponseTime: number;
  maxResponseTime: number;
  requestsPerSecond: number;
  p95ResponseTime: number;
  p99ResponseTime: number;
}

describe('Load Testing', () => {
  let authToken: string;
  const responseTimes: number[] = [];

  beforeAll(async () => {
    // Setup authentication for load tests
    const loginResponse = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'loadtest@example.com',
        password: 'LoadTest123!'
      });

    if (loginResponse.status === 200) {
      authToken = loginResponse.body.data.token;
    } else {
      // Create test user if doesn't exist
      await request(app)
        .post('/api/auth/register')
        .send({
          email: 'loadtest@example.com',
          password: 'LoadTest123!',
          firstName: 'Load',
          lastName: 'Test'
        });

      const retryLogin = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'loadtest@example.com',
          password: 'LoadTest123!'
        });

      authToken = retryLogin.body.data.token;
    }
  });

  afterAll(async () => {
    // Cleanup
    console.log('Load test cleanup completed');
  });

  const runLoadTest = async (
    endpoint: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    payload?: any,
    concurrency: number = 10,
    totalRequests: number = 100,
    requiresAuth: boolean = true
  ): Promise<LoadTestResult> => {
    const results: number[] = [];
    const errors: number[] = [];
    const startTime = performance.now();

    const makeRequest = async (): Promise<number> => {
      const requestStart = performance.now();
      
      try {
        let req = request(app)[method.toLowerCase() as keyof typeof request];
        
        if (requiresAuth) {
          req = req.set('Authorization', `Bearer ${authToken}`);
        }

        if (payload && (method === 'POST' || method === 'PUT')) {
          req = req.send(payload);
        }

        const response = await req;
        const responseTime = performance.now() - requestStart;
        
        if (response.status >= 200 && response.status < 400) {
          results.push(responseTime);
          return responseTime;
        } else {
          errors.push(response.status);
          return -1;
        }
      } catch (error) {
        errors.push(500);
        return -1;
      }
    };

    // Run requests in batches to control concurrency
    const batches = Math.ceil(totalRequests / concurrency);
    
    for (let batch = 0; batch < batches; batch++) {
      const batchSize = Math.min(concurrency, totalRequests - batch * concurrency);
      const promises = Array(batchSize).fill(null).map(() => makeRequest());
      
      await Promise.all(promises);
    }

    const endTime = performance.now();
    const totalTime = (endTime - startTime) / 1000; // Convert to seconds

    results.sort((a, b) => a - b);
    
    const p95Index = Math.floor(results.length * 0.95);
    const p99Index = Math.floor(results.length * 0.99);

    return {
      totalRequests,
      successfulRequests: results.length,
      failedRequests: errors.length,
      averageResponseTime: results.reduce((sum, time) => sum + time, 0) / results.length,
      minResponseTime: results[0] || 0,
      maxResponseTime: results[results.length - 1] || 0,
      requestsPerSecond: totalRequests / totalTime,
      p95ResponseTime: results[p95Index] || 0,
      p99ResponseTime: results[p99Index] || 0
    };
  };

  describe('API Endpoint Load Tests', () => {
    it('should handle load on bond listing endpoint', async () => {
      const result = await runLoadTest('/api/bonds', 'GET', null, 20, 200, true);
      
      console.log('Bond Listing Load Test Results:', result);
      
      expect(result.successfulRequests).toBeGreaterThan(result.totalRequests * 0.95); // 95% success rate
      expect(result.averageResponseTime).toBeLessThan(1000); // Under 1 second average
      expect(result.p95ResponseTime).toBeLessThan(2000); // 95th percentile under 2 seconds
    }, 30000);

    it('should handle load on market data endpoint', async () => {
      const result = await runLoadTest('/api/market-data/bonds', 'GET', null, 15, 150, false);
      
      console.log('Market Data Load Test Results:', result);
      
      expect(result.successfulRequests).toBeGreaterThan(result.totalRequests * 0.95);
      expect(result.averageResponseTime).toBeLessThan(500); // Market data should be fast
      expect(result.requestsPerSecond).toBeGreaterThan(10);
    }, 25000);

    it('should handle load on trading order placement', async () => {
      const orderPayload = {
        bondId: 'test-bond-1',
        type: 'BUY',
        quantity: 1,
        price: 1000,
        orderType: 'LIMIT'
      };

      const result = await runLoadTest('/api/trading/orders', 'POST', orderPayload, 5, 50, true);
      
      console.log('Order Placement Load Test Results:', result);
      
      expect(result.successfulRequests).toBeGreaterThan(result.totalRequests * 0.90); // 90% success rate for writes
      expect(result.averageResponseTime).toBeLessThan(2000); // Under 2 seconds for order placement
    }, 20000);

    it('should handle load on portfolio retrieval', async () => {
      const result = await runLoadTest('/api/portfolio', 'GET', null, 10, 100, true);
      
      console.log('Portfolio Load Test Results:', result);
      
      expect(result.successfulRequests).toBeGreaterThan(result.totalRequests * 0.95);
      expect(result.averageResponseTime).toBeLessThan(800);
      expect(result.p99ResponseTime).toBeLessThan(3000);
    }, 20000);

    it('should handle load on analytics endpoints', async () => {
      const result = await runLoadTest('/api/analytics/market-overview', 'GET', null, 8, 80, false);
      
      console.log('Analytics Load Test Results:', result);
      
      expect(result.successfulRequests).toBeGreaterThan(result.totalRequests * 0.95);
      expect(result.averageResponseTime).toBeLessThan(1500); // Analytics can be slower
    }, 20000);
  });

  describe('Concurrent User Simulation', () => {
    it('should handle multiple concurrent user sessions', async () => {
      const userSessions = 10;
      const actionsPerUser = 20;
      
      const simulateUserSession = async (userId: number): Promise<LoadTestResult[]> => {
        const sessionResults: LoadTestResult[] = [];
        
        // Simulate user login
        const loginResult = await runLoadTest('/api/auth/login', 'POST', {
          email: `user${userId}@example.com`,
          password: 'TestPassword123!'
        }, 1, 1, false);
        sessionResults.push(loginResult);

        // Simulate browsing bonds
        const browseResult = await runLoadTest('/api/bonds', 'GET', null, 1, 5, true);
        sessionResults.push(browseResult);

        // Simulate checking portfolio
        const portfolioResult = await runLoadTest('/api/portfolio', 'GET', null, 1, 3, true);
        sessionResults.push(portfolioResult);

        // Simulate market data checks
        const marketDataResult = await runLoadTest('/api/market-data/bonds', 'GET', null, 1, 5, false);
        sessionResults.push(marketDataResult);

        return sessionResults;
      };

      const allSessions = await Promise.all(
        Array(userSessions).fill(null).map((_, i) => simulateUserSession(i))
      );

      const totalRequests = allSessions.flat().reduce((sum, result) => sum + result.totalRequests, 0);
      const totalSuccessful = allSessions.flat().reduce((sum, result) => sum + result.successfulRequests, 0);
      const overallSuccessRate = (totalSuccessful / totalRequests) * 100;

      console.log(`Concurrent Users Test: ${userSessions} users, ${totalRequests} total requests`);
      console.log(`Overall success rate: ${overallSuccessRate.toFixed(2)}%`);

      expect(overallSuccessRate).toBeGreaterThan(90);
    }, 60000);
  });

  describe('Stress Testing', () => {
    it('should handle high-frequency trading simulation', async () => {
      const orders = Array(100).fill(null).map((_, i) => ({
        bondId: `bond-${i % 10}`, // Distribute across 10 bonds
        type: i % 2 === 0 ? 'BUY' : 'SELL',
        quantity: Math.floor(Math.random() * 10) + 1,
        price: 1000 + Math.floor(Math.random() * 100),
        orderType: 'LIMIT'
      }));

      const startTime = performance.now();
      const results = await Promise.allSettled(
        orders.map(order => 
          request(app)
            .post('/api/trading/orders')
            .set('Authorization', `Bearer ${authToken}`)
            .send(order)
        )
      );
      const endTime = performance.now();

      const successful = results.filter(r => r.status === 'fulfilled').length;
      const failed = results.filter(r => r.status === 'rejected').length;
      const totalTime = (endTime - startTime) / 1000;
      const ordersPerSecond = orders.length / totalTime;

      console.log(`High-Frequency Trading Test:`);
      console.log(`- Orders placed: ${orders.length}`);
      console.log(`- Successful: ${successful}`);
      console.log(`- Failed: ${failed}`);
      console.log(`- Orders per second: ${ordersPerSecond.toFixed(2)}`);
      console.log(`- Total time: ${totalTime.toFixed(2)}s`);

      expect(successful).toBeGreaterThan(orders.length * 0.85); // 85% success rate under stress
      expect(ordersPerSecond).toBeGreaterThan(5); // At least 5 orders per second
    }, 30000);

    it('should handle memory stress test', async () => {
      // Test with large payloads
      const largePayload = {
        data: 'x'.repeat(10000), // 10KB payload
        metadata: Array(100).fill(null).map((_, i) => ({
          key: `key_${i}`,
          value: `value_${i}`.repeat(100)
        }))
      };

      const result = await runLoadTest('/api/test/large-payload', 'POST', largePayload, 5, 25, true);
      
      console.log('Memory Stress Test Results:', result);
      
      // More lenient expectations for stress test
      expect(result.successfulRequests).toBeGreaterThan(result.totalRequests * 0.80);
      expect(result.averageResponseTime).toBeLessThan(5000); // 5 seconds for large payloads
    }, 25000);
  });

  describe('Database Load Testing', () => {
    it('should handle concurrent database operations', async () => {
      const operations = [
        { endpoint: '/api/bonds', method: 'GET' as const },
        { endpoint: '/api/portfolio', method: 'GET' as const },
        { endpoint: '/api/trading/history', method: 'GET' as const },
        { endpoint: '/api/transactions', method: 'GET' as const }
      ];

      const results = await Promise.all(
        operations.map(op => 
          runLoadTest(op.endpoint, op.method, null, 15, 75, true)
        )
      );

      const totalRequests = results.reduce((sum, r) => sum + r.totalRequests, 0);
      const totalSuccessful = results.reduce((sum, r) => sum + r.successfulRequests, 0);
      const averageResponseTime = results.reduce((sum, r) => sum + r.averageResponseTime, 0) / results.length;

      console.log(`Database Load Test:`);
      console.log(`- Total requests: ${totalRequests}`);
      console.log(`- Successful: ${totalSuccessful}`);
      console.log(`- Success rate: ${((totalSuccessful / totalRequests) * 100).toFixed(2)}%`);
      console.log(`- Average response time: ${averageResponseTime.toFixed(2)}ms`);

      expect(totalSuccessful / totalRequests).toBeGreaterThan(0.95);
      expect(averageResponseTime).toBeLessThan(1000);
    }, 40000);
  });

  describe('Performance Benchmarks', () => {
    it('should meet performance SLA requirements', async () => {
      const benchmarks = [
        { endpoint: '/api/bonds', maxAvgTime: 500, maxP95Time: 1000 },
        { endpoint: '/api/market-data/bonds', maxAvgTime: 200, maxP95Time: 500 },
        { endpoint: '/api/portfolio', maxAvgTime: 800, maxP95Time: 1500 },
        { endpoint: '/api/analytics/market-overview', maxAvgTime: 1000, maxP95Time: 2000 }
      ];

      for (const benchmark of benchmarks) {
        const result = await runLoadTest(benchmark.endpoint, 'GET', null, 10, 50, true);
        
        console.log(`Benchmark for ${benchmark.endpoint}:`);
        console.log(`- Average: ${result.averageResponseTime.toFixed(2)}ms (SLA: ${benchmark.maxAvgTime}ms)`);
        console.log(`- P95: ${result.p95ResponseTime.toFixed(2)}ms (SLA: ${benchmark.maxP95Time}ms)`);
        
        expect(result.averageResponseTime).toBeLessThan(benchmark.maxAvgTime);
        expect(result.p95ResponseTime).toBeLessThan(benchmark.maxP95Time);
      }
    }, 60000);
  });
});