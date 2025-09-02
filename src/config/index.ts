import * as dotenv from 'dotenv';

dotenv.config();

export const config = {
  // Server Configuration
  port: parseInt(process.env.API_PORT || '3000'),
  nodeEnv: process.env.NODE_ENV || 'development',
  
  // Database Configuration
  database: {
    url: process.env.DATABASE_URL || 'postgresql://localhost:5432/bondflow_pro',
  },
  
  // Redis Configuration
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },
  
  // Blockchain Configuration
  blockchain: {
    privateKey: process.env.PRIVATE_KEY || '',
    rpcUrl: process.env.SEPOLIA_URL || 'http://localhost:8545',
    chainId: 1337,
  },
  
  // JWT Configuration
  jwt: {
    secret: process.env.JWT_SECRET || 'your-secret-key',
    expiresIn: '24h',
  },
  
  // AI/ML Configuration
  ml: {
    modelPath: process.env.ML_MODEL_PATH || './models',
    priceOracleApiKey: process.env.PRICE_ORACLE_API_KEY || '',
  },
  
  // KYC Configuration
  kyc: {
    providerApiKey: process.env.KYC_PROVIDER_API_KEY || '',
    providerUrl: process.env.KYC_PROVIDER_URL || '',
  },
  
  // Trading Configuration
  trading: {
    maxOrderSize: 1000000, // $1M
    minOrderSize: 1, // $1
    defaultSlippage: 0.005, // 0.5%
    maxSlippage: 0.05, // 5%
  },
  
  // Risk Management
  risk: {
    maxPositionSize: 0.1, // 10% of portfolio
    maxDailyTradingVolume: 10000000, // $10M
    impermanentLossThreshold: 0.05, // 5%
  },
};