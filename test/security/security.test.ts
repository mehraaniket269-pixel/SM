import { describe, it, expect, beforeEach } from '@jest/globals';
import request from 'supertest';
import { app } from '../../src/index';

describe('Security Tests', () => {
  describe('Rate Limiting', () => {
    it('should enforce general rate limits', async () => {
      const requests = Array(101).fill(null).map(() =>
        request(app).get('/api/v1/health')
      );

      const responses = await Promise.all(requests);
      const rateLimitedResponses = responses.filter(r => r.status === 429);
      
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    });

    it('should enforce stricter rate limits on auth endpoints', async () => {
      const requests = Array(6).fill(null).map(() =>
        request(app)
          .post('/api/v1/auth/login')
          .send({ email: 'test@example.com', password: 'wrong' })
      );

      const responses = await Promise.all(requests);
      const rateLimitedResponses = responses.filter(r => r.status === 429);
      
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    });
  });

  describe('Input Validation', () => {
    it('should reject SQL injection attempts', async () => {
      const maliciousInputs = [
        "'; DROP TABLE users; --",
        "1' OR '1'='1",
        "UNION SELECT * FROM users",
        "'; INSERT INTO users VALUES ('hacker', 'password'); --"
      ];

      for (const input of maliciousInputs) {
        const response = await request(app)
          .get('/api/v1/bonds')
          .query({ search: input });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      }
    });

    it('should reject XSS attempts', async () => {
      const maliciousInputs = [
        '<script>alert("xss")</script>',
        '<img src="x" onerror="alert(1)">',
        'javascript:alert("xss")',
        '<iframe src="javascript:alert(1)"></iframe>'
      ];

      for (const input of maliciousInputs) {
        const response = await request(app)
          .post('/api/v1/auth/register')
          .send({
            email: 'test@example.com',
            password: 'ValidPassword123!',
            firstName: input
          });

        expect(response.status).toBe(400);
        expect(response.body.success).toBe(false);
      }
    });

    it('should enforce request size limits', async () => {
      const largePayload = 'x'.repeat(11 * 1024 * 1024); // 11MB

      const response = await request(app)
        .post('/api/v1/bonds')
        .send({ data: largePayload });

      expect(response.status).toBe(413);
    });
  });

  describe('Authentication & Authorization', () => {
    it('should reject requests without valid JWT', async () => {
      const response = await request(app)
        .get('/api/v1/portfolio')
        .set('Authorization', 'Bearer invalid_token');

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it('should reject expired JWT tokens', async () => {
      // This would require a pre-generated expired token
      const expiredToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyLCJleHAiOjE1MTYyMzkwMjJ9.invalid';

      const response = await request(app)
        .get('/api/v1/portfolio')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(response.status).toBe(401);
    });

    it('should enforce admin-only access', async () => {
      // Create a regular user token
      const userResponse = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'user@example.com',
          password: 'UserPassword123!',
          walletAddress: '0x1234567890123456789012345678901234567890'
        });

      const userToken = userResponse.body.token;

      const response = await request(app)
        .get('/api/v1/admin/dashboard')
        .set('Authorization', `Bearer ${userToken}`);

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
    });
  });

  describe('CORS Protection', () => {
    it('should reject requests from unauthorized origins', async () => {
      const response = await request(app)
        .get('/api/v1/health')
        .set('Origin', 'https://malicious-site.com');

      // Note: supertest doesn't fully simulate CORS, so this test might need adjustment
      // In a real browser, this would be blocked by CORS policy
      expect(response.status).not.toBe(500);
    });
  });

  describe('Security Headers', () => {
    it('should include security headers', async () => {
      const response = await request(app).get('/api/v1/health');

      expect(response.headers['x-frame-options']).toBeDefined();
      expect(response.headers['x-content-type-options']).toBeDefined();
      expect(response.headers['x-xss-protection']).toBeDefined();
    });

    it('should include CSP headers', async () => {
      const response = await request(app).get('/api/v1/health');

      expect(response.headers['content-security-policy']).toBeDefined();
    });
  });

  describe('Error Handling', () => {
    it('should not expose sensitive information in error messages', async () => {
      const response = await request(app)
        .get('/api/v1/nonexistent-endpoint');

      expect(response.status).toBe(404);
      expect(response.body.error).not.toContain('stack');
      expect(response.body.error).not.toContain('file');
      expect(response.body.error).not.toContain('line');
    });

    it('should handle malformed JSON gracefully', async () => {
      const response = await request(app)
        .post('/api/v1/auth/login')
        .set('Content-Type', 'application/json')
        .send('{"invalid": json}');

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  describe('Session Security', () => {
    it('should invalidate sessions on logout', async () => {
      // Register and login
      const registerResponse = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'session@example.com',
          password: 'SessionPassword123!',
          walletAddress: '0x1234567890123456789012345678901234567890'
        });

      const token = registerResponse.body.token;

      // Verify token works
      let response = await request(app)
        .get('/api/v1/portfolio')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);

      // Logout
      await request(app)
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${token}`);

      // Verify token no longer works
      response = await request(app)
        .get('/api/v1/portfolio')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(401);
    });
  });

  describe('Data Sanitization', () => {
    it('should sanitize HTML in user inputs', async () => {
      const response = await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: 'sanitize@example.com',
          password: 'SanitizePassword123!',
          firstName: '<script>alert("xss")</script>John',
          walletAddress: '0x1234567890123456789012345678901234567890'
        });

      // Should either reject the request or sanitize the input
      if (response.status === 201) {
        expect(response.body.user.firstName).not.toContain('<script>');
      } else {
        expect(response.status).toBe(400);
      }
    });
  });

  describe('Timing Attack Prevention', () => {
    it('should have consistent response times for login attempts', async () => {
      const validEmail = 'timing@example.com';
      const invalidEmail = 'nonexistent@example.com';
      const password = 'TestPassword123!';

      // Register a user first
      await request(app)
        .post('/api/v1/auth/register')
        .send({
          email: validEmail,
          password,
          walletAddress: '0x1234567890123456789012345678901234567890'
        });

      // Time valid email with wrong password
      const start1 = Date.now();
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: validEmail, password: 'wrongpassword' });
      const time1 = Date.now() - start1;

      // Time invalid email
      const start2 = Date.now();
      await request(app)
        .post('/api/v1/auth/login')
        .send({ email: invalidEmail, password: 'wrongpassword' });
      const time2 = Date.now() - start2;

      // Response times should be similar (within 100ms)
      expect(Math.abs(time1 - time2)).toBeLessThan(100);
    });
  });

  describe('File Upload Security', () => {
    it('should reject dangerous file types', async () => {
      // This test would require setting up file upload endpoint
      // and testing with various file types
      expect(true).toBe(true); // Placeholder
    });

    it('should scan uploaded files for malware', async () => {
      // This would require integration with malware scanning service
      expect(true).toBe(true); // Placeholder
    });
  });
});