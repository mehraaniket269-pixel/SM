import express from 'express';
import cors from 'cors';
import { config } from './config';
import { logger } from './utils/logger';
import { monitoringService } from './services/monitoring-service';

// Import security middleware
import security from './middleware/security';

// Import routes
import tradingRoutes from './routes/trading';
import walletRoutes from './routes/wallet';
import portfolioRoutes from './routes/portfolio';
import marketDataRoutes from './routes/market-data';
import kycRoutes from './routes/kyc';
import adminRoutes from './routes/admin';

const app = express();

// Security middleware
app.use(security.securityHeaders);
app.use(cors(security.corsOptions));
app.use(security.ipFilter);
app.use(security.ddosProtection);
app.use(security.limitRequestSize());

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Security middleware
app.use(security.sanitizeInput);
app.use(security.preventSQLInjection);
app.use(security.preventXSS);
app.use(security.securityAuditLog);

// Request monitoring
app.use((req: express.Request, res: express.Response, next: express.NextFunction) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    const isError = res.statusCode >= 400;
    monitoringService.recordRequest(duration, isError);
  });
  
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    services: {
      trading_engine: 'operational',
      risk_management: 'operational',
      ai_services: 'operational'
    }
  });
});

// API routes
app.get('/api/v1', (req, res) => {
  res.json({ 
    message: 'BondFlow Pro API v1.0.0',
    endpoints: {
      trading: '/api/v1/trading',
      bonds: '/api/v1/bonds',
      portfolio: '/api/v1/trading/portfolio',
      orders: '/api/v1/trading/orders',
      amm: '/api/v1/trading/amm-trade',
      auth: '/api/v1/auth'
    },
    documentation: '/api/v1/docs'
  });
});

// Mount routes with rate limiting
app.use('/api/v1/trading', security.tradingRateLimit, tradingRoutes);
app.use('/api/v1/wallet', security.generalRateLimit, walletRoutes);
app.use('/api/v1/portfolio', security.generalRateLimit, portfolioRoutes);
app.use('/api/v1/market-data', security.generalRateLimit, marketDataRoutes);
app.use('/api/v1/kyc', security.generalRateLimit, kycRoutes);
app.use('/api/v1/admin', security.generalRateLimit, adminRoutes);

// API documentation endpoint
app.get('/api/v1/docs', (req, res) => {
  res.json({
    title: 'BondFlow Pro API Documentation',
    version: '1.0.0',
    description: 'AI-Powered & Tokenized Corporate Bond Marketplace API',
    endpoints: {
      trading: {
        'POST /api/v1/trading/orders': 'Place a new order',
        'DELETE /api/v1/trading/orders/:orderId': 'Cancel an order',
        'GET /api/v1/trading/order-book/:bondId': 'Get order book for a bond',
        'GET /api/v1/trading/portfolio': 'Get user portfolio',
        'POST /api/v1/trading/amm-trade': 'Execute AMM trade',
        'GET /api/v1/trading/risk-metrics': 'Get portfolio risk metrics',
        'GET /api/v1/trading/stats': 'Get trading statistics',
        'GET /api/v1/trading/market-data/:bondId': 'Get market data for a bond',
        'GET /api/v1/trading/trade-history': 'Get user trade history'
      }
    },
    authentication: {
      type: 'Bearer Token',
      header: 'Authorization: Bearer <token>'
    },
    examples: {
      placeOrder: {
        bondId: 'bond_123',
        type: 'BUY',
        orderType: 'LIMIT',
        quantity: 100,
        price: 99.50
      },
      ammTrade: {
        bondId: 'bond_123',
        type: 'BUY',
        quantity: 50,
        maxSlippage: 0.01
      }
    }
  });
});

// Error handling middleware
app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Unhandled error:', err);
  res.status(500).json({ 
    success: false,
    error: 'Internal server error',
    message: config.nodeEnv === 'development' ? err.message : 'Something went wrong'
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ 
    success: false,
    error: 'Route not found',
    message: `The requested endpoint ${req.originalUrl} does not exist`
  });
});

const server = app.listen(config.port, () => {
  logger.info(`BondFlow Pro API server running on port ${config.port}`);
  logger.info(`Environment: ${config.nodeEnv}`);
  logger.info(`API Documentation available at: http://localhost:${config.port}/api/v1/docs`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  server.close(() => {
    logger.info('Process terminated');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  server.close(() => {
    logger.info('Process terminated');
    process.exit(0);
  });
});

export { app, server };