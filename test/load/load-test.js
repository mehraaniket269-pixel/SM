import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('errors');

// Test configuration
export const options = {
  stages: [
    { duration: '2m', target: 10 }, // Ramp up to 10 users
    { duration: '5m', target: 10 }, // Stay at 10 users
    { duration: '2m', target: 20 }, // Ramp up to 20 users
    { duration: '5m', target: 20 }, // Stay at 20 users
    { duration: '2m', target: 0 },  // Ramp down to 0 users
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'], // 95% of requests should be below 500ms
    http_req_failed: ['rate<0.1'],    // Error rate should be below 10%
    errors: ['rate<0.1'],             // Custom error rate should be below 10%
  },
};

const BASE_URL = 'http://localhost:3000';

// Test data
const testUser = {
  email: `test${Math.random()}@example.com`,
  password: 'TestPassword123!',
  walletAddress: '0x1234567890123456789012345678901234567890'
};

let authToken = '';

export function setup() {
  // Register test user
  const registerResponse = http.post(`${BASE_URL}/api/v1/auth/register`, JSON.stringify(testUser), {
    headers: { 'Content-Type': 'application/json' },
  });

  if (registerResponse.status === 201) {
    const responseBody = JSON.parse(registerResponse.body);
    return { token: responseBody.token };
  }

  return { token: '' };
}

export default function (data) {
  authToken = data.token;

  // Test scenarios with different weights
  const scenarios = [
    { name: 'getMarketData', weight: 30 },
    { name: 'getBonds', weight: 25 },
    { name: 'getPortfolio', weight: 20 },
    { name: 'placeOrder', weight: 15 },
    { name: 'getAnalytics', weight: 10 },
  ];

  const scenario = scenarios[Math.floor(Math.random() * scenarios.length)];

  switch (scenario.name) {
    case 'getMarketData':
      testGetMarketData();
      break;
    case 'getBonds':
      testGetBonds();
      break;
    case 'getPortfolio':
      testGetPortfolio();
      break;
    case 'placeOrder':
      testPlaceOrder();
      break;
    case 'getAnalytics':
      testGetAnalytics();
      break;
  }

  sleep(1); // Wait 1 second between requests
}

function testGetMarketData() {
  const response = http.get(`${BASE_URL}/api/v1/market-data/summary`);
  
  const success = check(response, {
    'market data status is 200': (r) => r.status === 200,
    'market data response time < 500ms': (r) => r.timings.duration < 500,
    'market data has valid structure': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.success === true && body.data !== undefined;
      } catch (e) {
        return false;
      }
    },
  });

  errorRate.add(!success);
}

function testGetBonds() {
  const response = http.get(`${BASE_URL}/api/v1/bonds`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  
  const success = check(response, {
    'bonds status is 200': (r) => r.status === 200,
    'bonds response time < 300ms': (r) => r.timings.duration < 300,
    'bonds response is array': (r) => {
      try {
        const body = JSON.parse(r.body);
        return Array.isArray(body.data);
      } catch (e) {
        return false;
      }
    },
  });

  errorRate.add(!success);
}

function testGetPortfolio() {
  if (!authToken) return;

  const response = http.get(`${BASE_URL}/api/v1/portfolio`, {
    headers: { Authorization: `Bearer ${authToken}` },
  });
  
  const success = check(response, {
    'portfolio status is 200': (r) => r.status === 200,
    'portfolio response time < 400ms': (r) => r.timings.duration < 400,
    'portfolio has metrics': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.success === true && body.metrics !== undefined;
      } catch (e) {
        return false;
      }
    },
  });

  errorRate.add(!success);
}

function testPlaceOrder() {
  if (!authToken) return;

  const orderData = {
    bondId: 'BOND001',
    type: 'BUY',
    orderType: 'LIMIT',
    quantity: Math.floor(Math.random() * 100) + 1,
    price: 99 + Math.random() * 2, // Price between 99-101
  };

  const response = http.post(`${BASE_URL}/api/v1/orders`, JSON.stringify(orderData), {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    },
  });
  
  const success = check(response, {
    'order placement status is 201 or 400': (r) => r.status === 201 || r.status === 400,
    'order response time < 600ms': (r) => r.timings.duration < 600,
    'order response has structure': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.success !== undefined;
      } catch (e) {
        return false;
      }
    },
  });

  errorRate.add(!success);
}

function testGetAnalytics() {
  const response = http.get(`${BASE_URL}/api/v1/market-data/sectors`);
  
  const success = check(response, {
    'analytics status is 200': (r) => r.status === 200,
    'analytics response time < 800ms': (r) => r.timings.duration < 800,
    'analytics has data': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.success === true && Array.isArray(body.data);
      } catch (e) {
        return false;
      }
    },
  });

  errorRate.add(!success);
}

export function teardown(data) {
  // Cleanup if needed
  console.log('Load test completed');
}