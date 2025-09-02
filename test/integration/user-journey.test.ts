import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { app } from '../../src/index';
import { kycService } from '../../src/services/kyc-service';
import { walletService } from '../../src/services/wallet-service';
import { tradingEngineService } from '../../src/services/trading-engine';

describe('End-to-End User Journey', () => {
  let userToken: string;
  let userId: string;
  let bondId: string;

  beforeAll(async () => {
    // Setup test environment
    // In a real implementation, setup test database and blockchain
  });

  afterAll(async () => {
    // Cleanup test environment
  });

  describe('User Onboarding Journey', () => {
    it('should register a new user', async () => {
      const response = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'test@example.com',
          password: 'TestPassword123!',
          walletAddress: '0x1234567890123456789012345678901234567890'
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.token).toBeDefined();
      
      userToken = response.body.token;
      userId = response.body.user.id;
    });

    it('should initiate KYC process', async () => {
      const response = await request(app)
        .post('/api/v1/kyc/initiate')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          firstName: 'John',
          lastName: 'Doe',
          dateOfBirth: '1990-01-01',
          nationality: 'US',
          address: {
            street: '123 Main St',
            city: 'New York',
            state: 'NY',
            postalCode: '10001',
            country: 'US'
          },
          phoneNumber: '+1234567890',
          email: 'test@example.com'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.kycId).toBeDefined();
    });

    it('should upload KYC documents', async () => {
      // Mock file upload
      const response = await request(app)
        .post('/api/v1/kyc/upload-document')
        .set('Authorization', `Bearer ${userToken}`)
        .field('documentType', 'PASSPORT')
        .attach('document', Buffer.from('mock file content'), 'passport.jpg');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.documentId).toBeDefined();
    });

    it('should check KYC status', async () => {
      const response = await request(app)
        .get('/api/v1/kyc/status')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.verificationStatus).toBeDefined();
    });
  });

  describe('Bond Trading Journey', () => {
    it('should get available bonds', async () => {
      const response = await request(app)
        .get('/api/v1/bonds')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      
      if (response.body.data.length > 0) {
        bondId = response.body.data[0].id;
      }
    });

    it('should get bond market data', async () => {
      if (!bondId) {
        // Create a mock bond for testing
        bondId = 'BOND001';
      }

      const response = await request(app)
        .get(`/api/v1/market-data/bonds/${bondId}`)
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.bondId).toBe(bondId);
    });

    it('should get AI price suggestion', async () => {
      const response = await request(app)
        .post('/api/v1/ai/price-discovery')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          bondId,
          orderType: 'BUY',
          quantity: 100
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.suggestedPrice).toBeDefined();
    });

    it('should place a buy order', async () => {
      const response = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          bondId,
          type: 'BUY',
          orderType: 'LIMIT',
          quantity: 100,
          price: 99.50
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.orderId).toBeDefined();
    });

    it('should get user portfolio', async () => {
      const response = await request(app)
        .get('/api/v1/portfolio')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.portfolio).toBeDefined();
      expect(response.body.metrics).toBeDefined();
    });

    it('should get transaction history', async () => {
      const response = await request(app)
        .get('/api/v1/portfolio/transactions')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.transactions)).toBe(true);
    });
  });

  describe('AMM Pool Journey', () => {
    it('should get available AMM pools', async () => {
      const response = await request(app)
        .get('/api/v1/amm/pools')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should provide liquidity to AMM pool', async () => {
      const response = await request(app)
        .post('/api/v1/amm/add-liquidity')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          bondId,
          bondAmount: 1000,
          stablecoinAmount: 99500
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.lpTokens).toBeDefined();
    });

    it('should swap tokens in AMM pool', async () => {
      const response = await request(app)
        .post('/api/v1/amm/swap')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          bondId,
          inputToken: 'STABLECOIN',
          inputAmount: 1000,
          minOutputAmount: 9.5
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.outputAmount).toBeDefined();
    });
  });

  describe('Notification Journey', () => {
    it('should create price alert', async () => {
      const response = await request(app)
        .post('/api/v1/notifications/price-alert')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          bondId,
          alertType: 'ABOVE',
          threshold: 101.0
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.alertId).toBeDefined();
    });

    it('should get user notifications', async () => {
      const response = await request(app)
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should update notification preferences', async () => {
      const response = await request(app)
        .put('/api/v1/notifications/preferences')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          priceAlerts: true,
          couponPayments: true,
          emailEnabled: true,
          pushEnabled: false
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('Analytics Journey', () => {
    it('should get market summary', async () => {
      const response = await request(app)
        .get('/api/v1/market-data/summary');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.totalMarketValue).toBeDefined();
    });

    it('should get sector analysis', async () => {
      const response = await request(app)
        .get('/api/v1/market-data/sectors');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should get yield curves', async () => {
      const response = await request(app)
        .get('/api/v1/market-data/yield-curves');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should get portfolio analytics', async () => {
      const response = await request(app)
        .get('/api/v1/portfolio/analytics')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.analytics).toBeDefined();
    });
  });

  describe('Risk Management Journey', () => {
    it('should calculate portfolio risk metrics', async () => {
      const response = await request(app)
        .get('/api/v1/risk/portfolio-metrics')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.valueAtRisk).toBeDefined();
    });

    it('should perform stress test', async () => {
      const response = await request(app)
        .post('/api/v1/risk/stress-test')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          scenario: 'INTEREST_RATE_SHOCK',
          shockSize: 0.02
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.portfolioImpact).toBeDefined();
    });
  });

  describe('Wallet Integration Journey', () => {
    it('should connect wallet', async () => {
      const response = await request(app)
        .post('/api/v1/wallet/connect')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          walletType: 'metamask',
          address: '0x1234567890123456789012345678901234567890',
          signature: 'mock_signature'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('should get wallet balance', async () => {
      const response = await request(app)
        .get('/api/v1/wallet/balance')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.balance).toBeDefined();
    });

    it('should sign transaction', async () => {
      const response = await request(app)
        .post('/api/v1/wallet/sign-transaction')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          to: '0x1234567890123456789012345678901234567890',
          value: '1000000000000000000', // 1 ETH in wei
          data: '0x'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.transactionHash).toBeDefined();
    });
  });

  describe('Error Handling Journey', () => {
    it('should handle invalid bond ID', async () => {
      const response = await request(app)
        .get('/api/v1/market-data/bonds/INVALID_BOND')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it('should handle insufficient funds', async () => {
      const response = await request(app)
        .post('/api/v1/orders')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          bondId,
          type: 'BUY',
          orderType: 'MARKET',
          quantity: 1000000, // Very large quantity
          price: 100
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('insufficient');
    });

    it('should handle unauthorized access', async () => {
      const response = await request(app)
        .get('/api/v1/portfolio')
        .set('Authorization', 'Bearer invalid_token');

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it('should handle rate limiting', async () => {
      // Make multiple rapid requests to trigger rate limiting
      const promises = Array(20).fill(null).map(() =>
        request(app)
          .get('/api/v1/market-data/summary')
          .set('Authorization', `Bearer ${userToken}`)
      );

      const responses = await Promise.all(promises);
      const rateLimitedResponses = responses.filter(r => r.status === 429);
      
      // Should have some rate limited responses
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    });
  });

  describe('Performance Journey', () => {
    it('should handle concurrent requests efficiently', async () => {
      const startTime = Date.now();
      
      const promises = Array(10).fill(null).map(() =>
        request(app)
          .get('/api/v1/market-data/bonds')
          .set('Authorization', `Bearer ${userToken}`)
      );

      const responses = await Promise.all(promises);
      const endTime = Date.now();
      
      // All requests should succeed
      responses.forEach(response => {
        expect(response.status).toBe(200);
      });
      
      // Should complete within reasonable time (5 seconds)
      expect(endTime - startTime).toBeLessThan(5000);
    });

    it('should handle large data sets efficiently', async () => {
      const response = await request(app)
        .get('/api/v1/market-data/history/BOND001?startDate=2023-01-01&endDate=2023-12-31')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });
  });
});