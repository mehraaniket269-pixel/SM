import { Order, User, Portfolio } from '../types';
import { logger } from '../utils/logger';
import { config } from '../config';

export interface RiskLimits {
  maxPositionSize: number;
  maxDailyTradingVolume: number;
  maxOrderSize: number;
  maxConcentrationRisk: number;
  maxLeverage: number;
}

export interface RiskMetrics {
  portfolioValue: number;
  totalExposure: number;
  concentrationRisk: number;
  creditRiskExposure: number;
  durationRisk: number;
  liquidityRisk: number;
  varEstimate: number; // Value at Risk
}

export interface ComplianceCheck {
  isCompliant: boolean;
  violations: string[];
  warnings: string[];
}

export interface SuspiciousActivity {
  userId: string;
  activityType: string;
  description: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  timestamp: Date;
  metadata: Record<string, any>;
}

export class RiskManagementService {
  private userRiskLimits: Map<string, RiskLimits> = new Map();
  private suspiciousActivities: SuspiciousActivity[] = [];
  private dailyTradingVolumes: Map<string, number> = new Map();

  constructor() {
    // Initialize default risk limits
    this.setDefaultRiskLimits();
  }

  /**
   * Validate order against risk limits
   */
  async validateOrder(order: Order, userProfile: User, portfolio: Portfolio): Promise<{
    isValid: boolean;
    reason?: string;
    riskScore: number;
  }> {
    try {
      const riskLimits = this.getUserRiskLimits(order.userId);
      const riskMetrics = await this.calculateRiskMetrics(portfolio);

      // Check order size limits
      if (order.quantity > riskLimits.maxOrderSize) {
        return {
          isValid: false,
          reason: `Order size ${order.quantity} exceeds maximum allowed ${riskLimits.maxOrderSize}`,
          riskScore: 1.0
        };
      }

      // Check daily trading volume
      const dailyVolume = this.getDailyTradingVolume(order.userId);
      const orderValue = order.quantity * (order.price || 100);
      
      if (dailyVolume + orderValue > riskLimits.maxDailyTradingVolume) {
        return {
          isValid: false,
          reason: `Daily trading volume limit exceeded`,
          riskScore: 0.9
        };
      }

      // Check position size limits
      const newPositionSize = this.calculateNewPositionSize(order, portfolio);
      if (newPositionSize > riskLimits.maxPositionSize) {
        return {
          isValid: false,
          reason: `Position size would exceed maximum allowed`,
          riskScore: 0.8
        };
      }

      // Check concentration risk
      const newConcentrationRisk = this.calculateConcentrationRisk(order, portfolio);
      if (newConcentrationRisk > riskLimits.maxConcentrationRisk) {
        return {
          isValid: false,
          reason: `Concentration risk too high`,
          riskScore: 0.7
        };
      }

      // Calculate overall risk score
      const riskScore = this.calculateOrderRiskScore(order, userProfile, riskMetrics);

      // High-risk orders require additional checks
      if (riskScore > 0.8) {
        const additionalChecks = await this.performAdditionalRiskChecks(order, userProfile);
        if (!additionalChecks.passed) {
          return {
            isValid: false,
            reason: additionalChecks.reason,
            riskScore
          };
        }
      }

      return {
        isValid: true,
        riskScore
      };

    } catch (error) {
      logger.error('Risk validation failed:', error);
      return {
        isValid: false,
        reason: 'Risk validation system error',
        riskScore: 1.0
      };
    }
  }

  /**
   * Calculate comprehensive risk metrics for a portfolio
   */
  async calculateRiskMetrics(portfolio: Portfolio): Promise<RiskMetrics> {
    try {
      const portfolioValue = portfolio.totalValue;
      const totalExposure = portfolio.bondHoldings.reduce((sum, holding) => sum + holding.currentValue, 0);

      // Concentration risk (largest single position as % of portfolio)
      const concentrationRisk = portfolio.bondHoldings.length > 0 
        ? Math.max(...portfolio.bondHoldings.map(h => h.currentValue)) / portfolioValue
        : 0;

      // Credit risk exposure (weighted by credit ratings)
      const creditRiskExposure = this.calculateCreditRiskExposure(portfolio);

      // Duration risk (interest rate sensitivity)
      const durationRisk = this.calculateDurationRisk(portfolio);

      // Liquidity risk
      const liquidityRisk = this.calculateLiquidityRisk(portfolio);

      // Value at Risk (simplified 1-day 95% VaR)
      const varEstimate = this.calculateVaR(portfolio);

      return {
        portfolioValue,
        totalExposure,
        concentrationRisk,
        creditRiskExposure,
        durationRisk,
        liquidityRisk,
        varEstimate
      };

    } catch (error) {
      logger.error('Risk metrics calculation failed:', error);
      throw error;
    }
  }

  /**
   * Perform KYC/AML compliance checks
   */
  async performComplianceCheck(userId: string, order: Order): Promise<ComplianceCheck> {
    const violations: string[] = [];
    const warnings: string[] = [];

    try {
      // Check for suspicious trading patterns
      const suspiciousPatterns = await this.detectSuspiciousPatterns(userId, order);
      if (suspiciousPatterns.length > 0) {
        suspiciousPatterns.forEach(pattern => {
          if (pattern.riskLevel === 'HIGH') {
            violations.push(pattern.description);
          } else {
            warnings.push(pattern.description);
          }
        });
      }

      // Check trading limits
      const dailyVolume = this.getDailyTradingVolume(userId);
      const orderValue = order.quantity * (order.price || 100);
      
      if (dailyVolume + orderValue > 10000000) { // $10M daily limit
        violations.push('Daily trading volume exceeds regulatory limit');
      }

      // Check for wash trading
      if (await this.detectWashTrading(userId, order)) {
        violations.push('Potential wash trading detected');
      }

      // Check for market manipulation
      if (await this.detectMarketManipulation(userId, order)) {
        violations.push('Potential market manipulation detected');
      }

      return {
        isCompliant: violations.length === 0,
        violations,
        warnings
      };

    } catch (error) {
      logger.error('Compliance check failed:', error);
      return {
        isCompliant: false,
        violations: ['Compliance system error'],
        warnings: []
      };
    }
  }

  /**
   * Monitor for impermanent loss in AMM pools
   */
  async monitorImpermanentLoss(poolId: string): Promise<{
    currentLoss: number;
    riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
    recommendation: string;
  }> {
    try {
      // This would integrate with AMM pool contracts
      // For now, simulate impermanent loss calculation
      const currentLoss = Math.random() * 0.1; // 0-10% loss

      let riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
      let recommendation = 'Continue providing liquidity';

      if (currentLoss > config.risk.impermanentLossThreshold) {
        riskLevel = 'HIGH';
        recommendation = 'Consider withdrawing liquidity to limit losses';
      } else if (currentLoss > config.risk.impermanentLossThreshold * 0.5) {
        riskLevel = 'MEDIUM';
        recommendation = 'Monitor closely and consider risk management actions';
      }

      return {
        currentLoss,
        riskLevel,
        recommendation
      };

    } catch (error) {
      logger.error('Impermanent loss monitoring failed:', error);
      throw error;
    }
  }

  /**
   * Assess counterparty risk
   */
  async assessCounterpartyRisk(userId: string): Promise<{
    riskScore: number;
    riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
    factors: string[];
  }> {
    try {
      let riskScore = 0;
      const factors: string[] = [];

      // Check trading history
      const tradingHistory = await this.getTradingHistory(userId);
      if (tradingHistory.defaultRate > 0.05) {
        riskScore += 0.3;
        factors.push('High historical default rate');
      }

      // Check account age
      if (tradingHistory.accountAge < 30) { // Less than 30 days
        riskScore += 0.2;
        factors.push('New account');
      }

      // Check trading volume consistency
      if (tradingHistory.volumeVolatility > 2.0) {
        riskScore += 0.2;
        factors.push('Inconsistent trading volume');
      }

      // Check KYC status
      const kycStatus = await this.getKYCStatus(userId);
      if (kycStatus !== 'VERIFIED') {
        riskScore += 0.4;
        factors.push('Incomplete KYC verification');
      }

      // Determine risk level
      let riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
      if (riskScore > 0.7) {
        riskLevel = 'HIGH';
      } else if (riskScore > 0.4) {
        riskLevel = 'MEDIUM';
      }

      return {
        riskScore: Math.min(1.0, riskScore),
        riskLevel,
        factors
      };

    } catch (error) {
      logger.error('Counterparty risk assessment failed:', error);
      throw error;
    }
  }

  /**
   * Private helper methods
   */

  private setDefaultRiskLimits(): void {
    const defaultLimits: RiskLimits = {
      maxPositionSize: config.risk.maxPositionSize,
      maxDailyTradingVolume: config.risk.maxDailyTradingVolume,
      maxOrderSize: config.trading.maxOrderSize,
      maxConcentrationRisk: 0.2, // 20% of portfolio
      maxLeverage: 1.0 // No leverage for bonds
    };

    // Set default limits for all users
    // In production, this would be user-specific
    this.userRiskLimits.set('default', defaultLimits);
  }

  private getUserRiskLimits(userId: string): RiskLimits {
    return this.userRiskLimits.get(userId) || this.userRiskLimits.get('default')!;
  }

  private getDailyTradingVolume(userId: string): number {
    const today = new Date().toDateString();
    const key = `${userId}_${today}`;
    return this.dailyTradingVolumes.get(key) || 0;
  }

  private calculateNewPositionSize(order: Order, portfolio: Portfolio): number {
    const currentHolding = portfolio.bondHoldings.find(h => h.bondId === order.bondId);
    const currentQuantity = currentHolding ? currentHolding.quantity : 0;
    
    if (order.type === 'BUY') {
      return currentQuantity + order.quantity;
    } else {
      return Math.max(0, currentQuantity - order.quantity);
    }
  }

  private calculateConcentrationRisk(order: Order, portfolio: Portfolio): number {
    const orderValue = order.quantity * (order.price || 100);
    const currentHolding = portfolio.bondHoldings.find(h => h.bondId === order.bondId);
    const currentValue = currentHolding ? currentHolding.currentValue : 0;
    
    let newValue = currentValue;
    if (order.type === 'BUY') {
      newValue += orderValue;
    } else {
      newValue = Math.max(0, newValue - orderValue);
    }

    return newValue / (portfolio.totalValue + (order.type === 'BUY' ? orderValue : 0));
  }

  private calculateOrderRiskScore(order: Order, userProfile: User, riskMetrics: RiskMetrics): number {
    let riskScore = 0;

    // Order size risk
    const orderValue = order.quantity * (order.price || 100);
    const sizeRisk = Math.min(1.0, orderValue / 1000000); // Normalize to $1M
    riskScore += sizeRisk * 0.3;

    // Market risk
    if (order.orderType === 'MARKET') {
      riskScore += 0.2; // Market orders have higher execution risk
    }

    // Concentration risk
    riskScore += riskMetrics.concentrationRisk * 0.3;

    // Credit risk
    riskScore += riskMetrics.creditRiskExposure * 0.2;

    return Math.min(1.0, riskScore);
  }

  private async performAdditionalRiskChecks(order: Order, userProfile: User): Promise<{
    passed: boolean;
    reason?: string;
  }> {
    // Additional checks for high-risk orders
    
    // Check if user has sufficient experience
    if (userProfile.riskProfile === 'CONSERVATIVE' && order.quantity > 1000) {
      return {
        passed: false,
        reason: 'Large order size not suitable for conservative risk profile'
      };
    }

    // Check for unusual trading patterns
    const recentOrders = await this.getRecentOrders(order.userId);
    if (recentOrders.length > 10) { // More than 10 orders in recent period
      return {
        passed: false,
        reason: 'Unusual trading frequency detected'
      };
    }

    return { passed: true };
  }

  private calculateCreditRiskExposure(portfolio: Portfolio): number {
    // Simplified credit risk calculation
    // In production, this would use actual credit ratings and PD models
    let totalRisk = 0;
    let totalValue = 0;

    for (const holding of portfolio.bondHoldings) {
      // Assume higher risk for larger positions (simplified)
      const riskWeight = Math.min(0.1, holding.currentValue / 100000); // Max 10% risk weight
      totalRisk += holding.currentValue * riskWeight;
      totalValue += holding.currentValue;
    }

    return totalValue > 0 ? totalRisk / totalValue : 0;
  }

  private calculateDurationRisk(portfolio: Portfolio): number {
    // Simplified duration risk calculation
    // In production, this would use actual bond durations
    let weightedDuration = 0;
    let totalValue = 0;

    for (const holding of portfolio.bondHoldings) {
      // Assume average duration of 5 years (simplified)
      const duration = 5.0;
      weightedDuration += holding.currentValue * duration;
      totalValue += holding.currentValue;
    }

    return totalValue > 0 ? weightedDuration / totalValue : 0;
  }

  private calculateLiquidityRisk(portfolio: Portfolio): number {
    // Simplified liquidity risk calculation
    let illiquidValue = 0;
    let totalValue = 0;

    for (const holding of portfolio.bondHoldings) {
      // Assume 20% of bonds are illiquid (simplified)
      if (Math.random() < 0.2) {
        illiquidValue += holding.currentValue;
      }
      totalValue += holding.currentValue;
    }

    return totalValue > 0 ? illiquidValue / totalValue : 0;
  }

  private calculateVaR(portfolio: Portfolio): number {
    // Simplified 1-day 95% VaR calculation
    // In production, this would use historical simulation or Monte Carlo
    const portfolioValue = portfolio.totalValue;
    const volatility = 0.02; // Assume 2% daily volatility
    const confidenceLevel = 1.96; // 95% confidence

    return portfolioValue * volatility * confidenceLevel;
  }

  private async detectSuspiciousPatterns(userId: string, order: Order): Promise<SuspiciousActivity[]> {
    const activities: SuspiciousActivity[] = [];

    // Check for rapid-fire trading
    const recentOrders = await this.getRecentOrders(userId, 300); // Last 5 minutes
    if (recentOrders.length > 5) {
      activities.push({
        userId,
        activityType: 'RAPID_TRADING',
        description: 'Unusually high trading frequency',
        riskLevel: 'MEDIUM',
        timestamp: new Date(),
        metadata: { orderCount: recentOrders.length }
      });
    }

    // Check for round-trip trading
    const roundTripPattern = this.detectRoundTripPattern(recentOrders, order);
    if (roundTripPattern) {
      activities.push({
        userId,
        activityType: 'ROUND_TRIP',
        description: 'Potential round-trip trading pattern',
        riskLevel: 'HIGH',
        timestamp: new Date(),
        metadata: { pattern: roundTripPattern }
      });
    }

    return activities;
  }

  private async detectWashTrading(userId: string, order: Order): Promise<boolean> {
    // Simplified wash trading detection
    // In production, this would analyze cross-account patterns
    const recentOrders = await this.getRecentOrders(userId, 3600); // Last hour
    
    // Look for buy-sell pairs of same quantity and similar price
    for (const recentOrder of recentOrders) {
      if (recentOrder.bondId === order.bondId &&
          recentOrder.type !== order.type &&
          Math.abs(recentOrder.quantity - order.quantity) < 0.01 &&
          Math.abs((recentOrder.price || 0) - (order.price || 0)) < 0.1) {
        return true;
      }
    }

    return false;
  }

  private async detectMarketManipulation(userId: string, order: Order): Promise<boolean> {
    // Simplified market manipulation detection
    // Check for large orders that might move the market
    const orderValue = order.quantity * (order.price || 100);
    
    // Flag orders larger than $1M as potential manipulation
    if (orderValue > 1000000) {
      return true;
    }

    return false;
  }

  private detectRoundTripPattern(recentOrders: Order[], currentOrder: Order): any {
    // Look for buy-sell-buy or sell-buy-sell patterns
    if (recentOrders.length < 2) return null;

    const lastOrder = recentOrders[recentOrders.length - 1];
    const secondLastOrder = recentOrders[recentOrders.length - 2];

    if (lastOrder.bondId === currentOrder.bondId &&
        secondLastOrder.bondId === currentOrder.bondId &&
        lastOrder.type !== currentOrder.type &&
        secondLastOrder.type === currentOrder.type) {
      return {
        orders: [secondLastOrder.id, lastOrder.id, currentOrder.id],
        pattern: `${secondLastOrder.type}-${lastOrder.type}-${currentOrder.type}`
      };
    }

    return null;
  }

  private async getTradingHistory(userId: string): Promise<{
    defaultRate: number;
    accountAge: number;
    volumeVolatility: number;
  }> {
    // Mock trading history
    return {
      defaultRate: Math.random() * 0.1, // 0-10% default rate
      accountAge: Math.random() * 365, // 0-365 days
      volumeVolatility: Math.random() * 3 // 0-3x volatility
    };
  }

  private async getKYCStatus(userId: string): Promise<string> {
    // Mock KYC status
    const statuses = ['VERIFIED', 'PENDING', 'REJECTED'];
    return statuses[Math.floor(Math.random() * statuses.length)];
  }

  private async getRecentOrders(userId: string, seconds: number = 3600): Promise<Order[]> {
    // Mock recent orders
    return [];
  }
}