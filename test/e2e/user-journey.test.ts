import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { app } from '../../src/index';
import { ethers } from 'ethers';

describe('End-to-End User Journey Tests', () => {
  let authToken: string;
  let userId: string;
  let bondId: string;
  let orderId: string;
  let walletAddress: string;

  beforeAll(async () => {
    // Setup test environment
    console.log('Setting up E2E test environment...');
    
    // Create a test wallet
    const wallet = ethers.Wallet.createRandom();
    walletAddress = wallet.address;
  });

  afterAll(async () => {
    // Cleanup test environment
    console.log('Cleaning up E2E test environment...');
  });

  describe('User Onboarding Journey', () => {
    it('should complete user registration', async () => {
      const userData = {
        email: 'test@example.com',
        password: 'SecurePassword123!',
        firstName: 'John',
        lastName: 'Doe',
        dateOfBirth: '1990-01-01',
        nationality: 'US'
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(userData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.user).toBeDefined();
      expect(response.body.data.user.email).toBe(userData.email);
      
      userId = response.body.data.user.id;
    });

    it('should verify email address', async () => {
      // Mock email verification
      const verificationToken = 'mock-verification-token';
      
      const response = await request(app)
        .post('/api/auth/verify-email')
        .send({ token: verificationToken })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('verified');
    });

    it('should login successfully', async () => {
      const loginData = {
        email: 'test@example.com',
        password: 'SecurePassword123!'
      };

      const response = await request(app)
        .post('/api/auth/login')
        .send(loginData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.token).toBeDefined();
      
      authToken = response.body.data.token;
    });

    it('should complete KYC process', async () => {
      const kycData = {
        personalInfo: {
          firstName: 'John',
          lastName: 'Doe',
          dateOfBirth: '1990-01-01',
          nationality: 'US',
          address: {
            street: '123 Main St',
            city: 'New York',
            state: 'NY',
            zipCode: '10001',
            country: 'US'
          }
        },
        documents: [
          {
            type: 'PASSPORT',
            number: 'P123456789',
            expiryDate: '2030-01-01',
            issuingCountry: 'US'
          }
        ],
        financialInfo: {
          employmentStatus: 'EMPLOYED',
          annualIncome: 100000,
          sourceOfFunds: 'SALARY',
          investmentExperience: 'INTERMEDIATE'
        }
      };

      const response = await request(app)
        .post('/api/kyc/submit')
        .set('Authorization', `Bearer ${authToken}`)
        .send(kycData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBe('SUBMITTED');
    });

    it('should connect wallet', async () => {
      const walletData = {
        address: walletAddress,
        providerType: 'metamask'
      };

      const response = await request(app)
        .post('/api/portfolio/wallet/connect')
        .set('Authorization', `Bearer ${authToken}`)
        .send(walletData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.connection.address).toBe(walletAddress);
    });
  });

  describe('Bond Discovery and Analysis', () => {
    it('should browse available bonds', async () => {
      const response = await request(app)
        .get('/api/bonds')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.bonds).toBeDefined();
      expect(Array.isArray(response.body.data.bonds)).toBe(true);
      
      if (response.body.data.bonds.length > 0) {
        bondId = response.body.data.bonds[0].id;
      }
    });

    it('should get bond details', async () => {
      if (!bondId) {
        // Create a test bond if none exists
        const bondData = {
          issuer: 'Test Corp',
          faceValue: 1000,
          couponRate: 0.05,
          maturityDate: '2025-12-31',
          creditRating: 'BBB',
          sector: 'Corporate'
        };

        const createResponse = await request(app)
          .post('/api/bonds')
          .set('Authorization', `Bearer ${authToken}`)
          .send(bondData)
          .expect(201);

        bondId = createResponse.body.data.bond.id;
      }

      const response = await request(app)
        .get(`/api/bonds/${bondId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.bond).toBeDefined();
      expect(response.body.data.bond.id).toBe(bondId);
    });

    it('should get market data for bond', async () => {
      const response = await request(app)
        .get(`/api/market-data/bonds/${bondId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
    });

    it('should get bond analytics', async () => {
      const response = await request(app)
        .get(`/api/analytics/bonds/${bondId}/performance`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
    });
  });

  describe('Trading Journey', () => {
    it('should place a buy order', async () => {
      const orderData = {
        bondId,
        type: 'BUY',
        quantity: 10,
        price: 1000,
        orderType: 'LIMIT'
      };

      const response = await request(app)
        .post('/api/trading/orders')
        .set('Authorization', `Bearer ${authToken}`)
        .send(orderData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.order).toBeDefined();
      expect(response.body.data.order.status).toBe('PENDING');
      
      orderId = response.body.data.order.id;
    });

    it('should get order status', async () => {
      const response = await request(app)
        .get(`/api/trading/orders/${orderId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.order).toBeDefined();
      expect(response.body.data.order.id).toBe(orderId);
    });

    it('should get order book', async () => {
      const response = await request(app)
        .get(`/api/trading/orderbook/${bondId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.orderBook).toBeDefined();
      expect(response.body.data.orderBook.bids).toBeDefined();
      expect(response.body.data.orderBook.asks).toBeDefined();
    });

    it('should get trading history', async () => {
      const response = await request(app)
        .get('/api/trading/history')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.trades).toBeDefined();
    });
  });

  describe('Portfolio Management', () => {
    it('should get portfolio overview', async () => {
      const response = await request(app)
        .get('/api/portfolio')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.portfolio).toBeDefined();
    });

    it('should get portfolio metrics', async () => {
      const response = await request(app)
        .get('/api/portfolio/metrics')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.metrics).toBeDefined();
    });

    it('should get bond holdings', async () => {
      const response = await request(app)
        .get('/api/portfolio/bonds')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.holdings).toBeDefined();
    });

    it('should get transaction history', async () => {
      const response = await request(app)
        .get('/api/transactions')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.transactions).toBeDefined();
    });
  });

  describe('AMM Pool Interaction', () => {
    it('should get available pools', async () => {
      const response = await request(app)
        .get('/api/amm/pools')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.pools).toBeDefined();
    });

    it('should add liquidity to pool', async () => {
      const liquidityData = {
        bondId,
        bondAmount: 1000,
        stablecoinAmount: 1000
      };

      const response = await request(app)
        .post('/api/amm/add-liquidity')
        .set('Authorization', `Bearer ${authToken}`)
        .send(liquidityData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data.transaction).toBeDefined();
    });

    it('should get pool analytics', async () => {
      const response = await request(app)
        .get(`/api/amm/pools/${bondId}/analytics`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.analytics).toBeDefined();
    });
  });

  describe('Notifications and Alerts', () => {
    it('should create price alert', async () => {
      const alertData = {
        type: 'PRICE',
        bondId,
        condition: {
          operator: '>',
          value: 1050
        },
        channels: ['EMAIL', 'PUSH']
      };

      const response = await request(app)
        .post('/api/notifications/alerts')
        .set('Authorization', `Bearer ${authToken}`)
        .send(alertData)
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
    });

    it('should get notifications', async () => {
      const response = await request(app)
        .get('/api/notifications')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.notifications).toBeDefined();
    });

    it('should update notification preferences', async () => {
      const preferences = {
        email: {
          enabled: true,
          frequency: 'IMMEDIATE'
        },
        push: {
          enabled: true,
          frequency: 'HOURLY'
        }
      };

      const response = await request(app)
        .put('/api/notifications/preferences')
        .set('Authorization', `Bearer ${authToken}`)
        .send(preferences)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
    });
  });

  describe('Analytics and Reporting', () => {
    it('should get market overview', async () => {
      const response = await request(app)
        .get('/api/analytics/market-overview')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
    });

    it('should get sector performance', async () => {
      const response = await request(app)
        .get('/api/analytics/sectors/performance')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
    });

    it('should get portfolio analytics', async () => {
      const response = await request(app)
        .get(`/api/analytics/portfolio/${userId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeDefined();
    });

    it('should export transaction data', async () => {
      const exportData = {
        dataType: 'transactions',
        format: 'csv',
        filters: {
          startDate: '2024-01-01',
          endDate: '2024-12-31'
        }
      };

      const response = await request(app)
        .post('/api/analytics/export')
        .set('Authorization', `Bearer ${authToken}`)
        .send(exportData)
        .expect(200);

      expect(response.headers['content-type']).toContain('text/csv');
    });
  });

  describe('Risk Management', () => {
    it('should get risk assessment', async () => {
      const response = await request(app)
        .get('/api/risk/assessment')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.riskScore).toBeDefined();
    });

    it('should run stress test', async () => {
      const scenarios = [
        {
          name: 'Interest Rate Shock',
          description: '200 basis point increase in interest rates',
          parameters: { interestRateChange: 0.02 }
        }
      ];

      const response = await request(app)
        .post('/api/analytics/stress-test')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ scenarios })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.scenarios).toBeDefined();
    });
  });

  describe('System Health and Monitoring', () => {
    it('should get system health', async () => {
      const response = await request(app)
        .get('/api/monitoring/health')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.status).toBeDefined();
    });

    it('should get system metrics', async () => {
      const response = await request(app)
        .get('/api/monitoring/metrics')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.metrics).toBeDefined();
    });
  });

  describe('Order Lifecycle', () => {
    it('should modify existing order', async () => {
      const updateData = {
        price: 1050,
        quantity: 8
      };

      const response = await request(app)
        .put(`/api/trading/orders/${orderId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send(updateData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.order.price).toBe(1050);
      expect(response.body.data.order.quantity).toBe(8);
    });

    it('should cancel order', async () => {
      const response = await request(app)
        .delete(`/api/trading/orders/${orderId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('cancelled');
    });
  });

  describe('Cleanup and Logout', () => {
    it('should disconnect wallet', async () => {
      const response = await request(app)
        .post('/api/portfolio/wallet/disconnect')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ address: walletAddress })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('disconnected');
    });

    it('should logout successfully', async () => {
      const response = await request(app)
        .post('/api/auth/logout')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.message).toContain('logged out');
    });
  });
});