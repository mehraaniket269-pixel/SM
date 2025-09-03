import express from 'express';
import cors from 'cors';
import { Request, Response } from 'express';

const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);

// Middleware
app.use(cors({
  origin: ['http://localhost:5000', 'http://0.0.0.0:5000', '*'],
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Basic logging middleware
app.use((req: Request, res: Response, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Health check endpoint
app.get('/health', (req: Request, res: Response) => {
  res.json({
    status: 'healthy',
    timestamp: new Date(),
    service: 'BondFlow Pro API',
    version: '1.0.0',
    uptime: process.uptime()
  });
});

// API root endpoint
app.get('/api/v1', (req: Request, res: Response) => {
  res.json({
    name: 'BondFlow Pro API',
    version: '1.0.0',
    description: 'AI-Powered DeFi Bond Trading Platform',
    status: 'operational',
    endpoints: {
      health: '/health',
      bonds: '/api/v1/bonds',
      trading: '/api/v1/trading',
      portfolio: '/api/v1/portfolio',
      marketData: '/api/v1/market-data',
      analytics: '/api/v1/analytics'
    },
    features: [
      'Bond Tokenization (ERC-721 & ERC-20)',
      'AI-Powered Price Discovery',
      'AMM Pools for Illiquid Bonds',
      'Real-time Market Data',
      'Portfolio Management',
      'Risk Analytics'
    ]
  });
});

// Mock Bonds API
app.get('/api/v1/bonds', (req: Request, res: Response) => {
  const mockBonds = [
    {
      id: 'BOND001',
      issuer: 'Apple Inc.',
      cusip: 'AAPL4.5%25',
      faceValue: 1000,
      couponRate: 4.5,
      maturityDate: '2025-12-31',
      creditRating: 'AAA',
      sector: 'Technology',
      currentPrice: 1025.50,
      yield: 4.2,
      duration: 2.1,
      volume24h: 2500000,
      lastTrade: new Date(),
      fractionalTokens: 1000000,
      availableTokens: 750000
    },
    {
      id: 'BOND002',
      issuer: 'Microsoft Corp.',
      cusip: 'MSFT3.8%26',
      faceValue: 1000,
      couponRate: 3.8,
      maturityDate: '2026-06-15',
      creditRating: 'AAA',
      sector: 'Technology',
      currentPrice: 995.75,
      yield: 3.9,
      duration: 2.8,
      volume24h: 1800000,
      lastTrade: new Date(),
      fractionalTokens: 800000,
      availableTokens: 600000
    },
    {
      id: 'BOND003',
      issuer: 'Tesla Inc.',
      cusip: 'TSLA5.2%24',
      faceValue: 1000,
      couponRate: 5.2,
      maturityDate: '2024-09-30',
      creditRating: 'BB+',
      sector: 'Automotive',
      currentPrice: 1050.25,
      yield: 4.8,
      duration: 0.8,
      volume24h: 3200000,
      lastTrade: new Date(),
      fractionalTokens: 500000,
      availableTokens: 200000
    }
  ];

  res.json({
    success: true,
    data: {
      bonds: mockBonds,
      count: mockBonds.length,
      totalMarketValue: mockBonds.reduce((sum, bond) => sum + (bond.currentPrice * bond.fractionalTokens / 1000), 0),
      timestamp: new Date()
    }
  });
});

// Get specific bond
app.get('/api/v1/bonds/:bondId', (req: Request, res: Response) => {
  const { bondId } = req.params;
  
  // Mock bond data (in real app, this would come from database)
  const bond = {
    id: bondId,
    issuer: 'Apple Inc.',
    cusip: 'AAPL4.5%25',
    faceValue: 1000,
    couponRate: 4.5,
    maturityDate: '2025-12-31',
    creditRating: 'AAA',
    sector: 'Technology',
    currentPrice: 1025.50,
    yield: 4.2,
    duration: 2.1,
    volume24h: 2500000,
    priceHistory: Array.from({ length: 30 }, (_, i) => ({
      date: new Date(Date.now() - (29 - i) * 24 * 60 * 60 * 1000),
      price: 1000 + Math.random() * 50
    }))
  };

  res.json({
    success: true,
    data: { bond }
  });
});

// Market Data API
app.get('/api/v1/market-data', (req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      overview: {
        totalMarketCap: 1500000000,
        totalVolume24h: 25000000,
        activeBonds: 150,
        averageYield: 4.25,
        bondCount: 150
      },
      topPerformers: [
        { bondId: 'BOND001', return: 5.2 },
        { bondId: 'BOND003', return: 4.8 },
        { bondId: 'BOND002', return: 3.9 }
      ],
      sectorBreakdown: [
        { sector: 'Technology', percentage: 35, yield: 4.1 },
        { sector: 'Healthcare', percentage: 20, yield: 4.3 },
        { sector: 'Financial', percentage: 25, yield: 4.5 },
        { sector: 'Energy', percentage: 12, yield: 5.1 },
        { sector: 'Other', percentage: 8, yield: 4.0 }
      ],
      timestamp: new Date()
    }
  });
});

// Portfolio API
app.get('/api/v1/portfolio', (req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      overview: {
        totalValue: 50000,
        totalPnL: 2500,
        totalPnLPercentage: 5.26,
        bondCount: 5,
        averageYield: 4.1,
        riskScore: 65
      },
      holdings: [
        { 
          bondId: 'BOND001', 
          issuer: 'Apple Inc.',
          quantity: 10, 
          value: 10255,
          pnl: 255,
          pnlPercentage: 2.55,
          yield: 4.2
        },
        { 
          bondId: 'BOND002', 
          issuer: 'Microsoft Corp.',
          quantity: 15, 
          value: 14936,
          pnl: -64,
          pnlPercentage: -0.43,
          yield: 3.9
        },
        { 
          bondId: 'BOND003', 
          issuer: 'Tesla Inc.',
          quantity: 8, 
          value: 8402,
          pnl: 402,
          pnlPercentage: 5.03,
          yield: 4.8
        }
      ],
      performance: {
        daily: 0.12,
        weekly: 1.45,
        monthly: 3.21,
        yearly: 8.75
      },
      allocation: {
        bySector: [
          { sector: 'Technology', percentage: 75 },
          { sector: 'Automotive', percentage: 25 }
        ],
        byRating: [
          { rating: 'AAA', percentage: 75 },
          { rating: 'BB+', percentage: 25 }
        ]
      }
    }
  });
});

// Trading API
app.get('/api/v1/trading/orderbook/:bondId', (req: Request, res: Response) => {
  const { bondId } = req.params;
  
  res.json({
    success: true,
    data: {
      bondId,
      orderBook: {
        bids: [
          { price: 1024.50, quantity: 100 },
          { price: 1024.00, quantity: 250 },
          { price: 1023.75, quantity: 150 }
        ],
        asks: [
          { price: 1025.50, quantity: 75 },
          { price: 1026.00, quantity: 200 },
          { price: 1026.25, quantity: 300 }
        ],
        spread: 1.00,
        lastPrice: 1025.00,
        volume24h: 2500000
      },
      timestamp: new Date()
    }
  });
});

// Analytics API
app.get('/api/v1/analytics/market-overview', (req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      marketMetrics: {
        totalIssuance: 1500000000,
        dailyVolume: 25000000,
        averageYield: 4.25,
        volatilityIndex: 12.5
      },
      trends: {
        yieldTrend: 'stable',
        volumeTrend: 'increasing',
        priceTrend: 'slightly_up'
      },
      riskMetrics: {
        marketRisk: 'medium',
        creditRisk: 'low',
        liquidityRisk: 'low'
      },
      timestamp: new Date()
    }
  });
});

// Error handling middleware
app.use((err: any, req: Request, res: Response, next: any) => {
  console.error('Error:', err);
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    message: err.message
  });
});

// 404 handler
app.use('*', (req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found',
    availableEndpoints: [
      'GET /health',
      'GET /api/v1',
      'GET /api/v1/bonds',
      'GET /api/v1/bonds/:bondId',
      'GET /api/v1/market-data',
      'GET /api/v1/portfolio',
      'GET /api/v1/trading/orderbook/:bondId',
      'GET /api/v1/analytics/market-overview'
    ]
  });
});

// Start server
if (require.main === module) {
  app.listen(PORT, 'localhost', () => {
    console.log('\n🚀 ===== BondFlow Pro API Server Started =====');
    console.log(`📡 Server: http://localhost:${PORT}`);
    console.log(`📊 Health: http://localhost:${PORT}/health`);
    console.log(`📈 API Info: http://localhost:${PORT}/api/v1`);
    console.log(`💰 Bonds: http://localhost:${PORT}/api/v1/bonds`);
    console.log(`📊 Market: http://localhost:${PORT}/api/v1/market-data`);
    console.log(`💼 Portfolio: http://localhost:${PORT}/api/v1/portfolio`);
    console.log(`📋 Analytics: http://localhost:${PORT}/api/v1/analytics/market-overview`);
    console.log('===============================================\n');
  });
}

export default app;