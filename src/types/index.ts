// Core domain types for BondFlow Pro

export interface Bond {
  id: string;
  nftTokenId: number;
  cusip: string;
  isin?: string;
  issuer: {
    name: string;
    address: string;
    creditRating: string;
  };
  details: {
    faceValue: number;
    couponRate: number;
    maturityDate: Date;
    issueDate: Date;
    paymentFrequency: 'QUARTERLY' | 'SEMI_ANNUAL' | 'ANNUAL';
  };
  tokenization: {
    fractionalTokenAddress: string;
    totalFractions: number;
    fractionValue: number;
    circulatingSupply: number;
  };
  status: 'ACTIVE' | 'MATURED' | 'DEFAULTED' | 'SUSPENDED';
}

export interface Order {
  id: string;
  userId: string;
  bondId: string;
  type: 'BUY' | 'SELL';
  orderType: 'MARKET' | 'LIMIT' | 'STOP';
  quantity: number;
  price?: number;
  stopPrice?: number;
  status: 'PENDING' | 'PARTIAL' | 'FILLED' | 'CANCELLED';
  createdAt: Date;
  expiresAt?: Date;
  aiSuggestions?: {
    recommendedPrice: number;
    confidence: number;
    reasoning: string;
  };
}

export interface AMMPool {
  id: string;
  bondId: string;
  bondTokenAddress: string;
  stablecoinAddress: string;
  reserves: {
    bondTokens: number;
    stablecoins: number;
  };
  totalLPTokens: number;
  feeRate: number;
  lpProviders: Array<{
    userId: string;
    lpTokens: number;
    sharePercentage: number;
  }>;
  riskMetrics: {
    impermanentLossRisk: number;
    volatility: number;
    lastRiskAssessment: Date;
  };
}

export interface Portfolio {
  userId: string;
  bondHoldings: Array<{
    bondId: string;
    fractionalTokens: number;
    averagePurchasePrice: number;
    currentValue: number;
    unrealizedPnL: number;
    nextCouponDate: Date;
    expectedCouponAmount: number;
  }>;
  lpPositions: Array<{
    poolId: string;
    lpTokens: number;
    underlyingValue: number;
    feesEarned: number;
    impermanentLoss: number;
  }>;
  cashBalance: {
    stablecoin: number;
    pendingSettlement: number;
  };
  riskMetrics: {
    totalValue: number;
    diversificationScore: number;
    creditRiskExposure: number;
    durationRisk: number;
  };
}

export interface User {
  id: string;
  walletAddress: string;
  email: string;
  kycStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  riskProfile: 'CONSERVATIVE' | 'MODERATE' | 'AGGRESSIVE';
  tradingLimits: {
    dailyLimit: number;
    positionLimit: number;
  };
  createdAt: Date;
  lastLoginAt: Date;
}