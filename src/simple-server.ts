import express from 'express';
import cors from 'cors';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date(),
    service: 'BondFlow Pro API',
    version: '1.0.0'
  });
});

// API info endpoint
app.get('/api/v1', (req, res) => {
  res.json({
    name: 'BondFlow Pro API',
    version: '1.0.0',
    description: 'AI-Powered DeFi Bond Trading Platform',
    endpoints: {
      health: '/health',
      bonds: '/api/v1/bonds',
      trading: '/api/v1/trading',
      portfolio: '/api/v1/portfolio',
      marketData: '/api/v1/market-data'
    }
  });
});

// Mock bonds endpoint
app.get('/api/v1/bonds', (req, res) => {
  const mockBonds = [
    {
      id: 'BOND001',
      issuer: 'Apple Inc.',
      faceValue: 1000,
      couponRate: 4.5,
      maturityDate: '2025-12-31',
      creditRating: 'AAA',
      sector: 'Technology',
      currentPrice: 1025.50,
      yield: 4.2
    },
    {
      id: 'BOND002', 
      issuer: 'Microsoft Corp.',
      faceValue: 1000,
      couponRate: 3.8,
      maturityDate: '2026-06-15',
      creditRating: 'AAA',
      sector: 'Technology',
      currentPrice: 995.75,
      yield: 3.9
    },
    {
      id: 'BOND003',
      issuer: 'Tesla Inc.',
      faceValue: 1000,
      couponRate: 5.2,
      maturityDate: '2024-09-30',
      creditRating: 'BB+',
      sector: 'Automotive',
      currentPrice: 1050.25,
      yield: 4.8
    }
  ];

  res.json({
    success: true,
    data: {
      bonds: mockBonds,
      count: mockBonds.length
    }
  });
});

// Mock market data endpoint
app.get('/api/v1/market-data', (req, res) => {
  res.json({
    success: true,
    data: {
      totalMarketCap: 1500000000,
      totalVolume24h: 25000000,
      activeBonds: 150,
      averageYield: 4.25,
      timestamp: new Date()
    }
  });
});

// Mock portfolio endpoint
app.get('/api/v1/portfolio', (req, res) => {
  res.json({
    success: true,
    data: {
      totalValue: 50000,
      totalPnL: 2500,
      bondCount: 5,
      averageYield: 4.1,
      holdings: [
        { bondId: 'BOND001', quantity: 10, value: 10255 },
        { bondId: 'BOND002', quantity: 15, value: 14936 },
        { bondId: 'BOND003', quantity: 8, value: 8402 }
      ]
    }
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 BondFlow Pro API Server running on http://localhost:${PORT}`);
  console.log(`📊 Health Check: http://localhost:${PORT}/health`);
  console.log(`📈 API Info: http://localhost:${PORT}/api/v1`);
  console.log(`💰 Bonds: http://localhost:${PORT}/api/v1/bonds`);
  console.log(`📊 Market Data: http://localhost:${PORT}/api/v1/market-data`);
  console.log(`💼 Portfolio: http://localhost:${PORT}/api/v1/portfolio`);
});

export default app;