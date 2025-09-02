import { Portfolio, Bond, User } from '../types';
import { logger } from '../utils/logger';
import { ethers } from 'ethers';

export interface PortfolioMetrics {
  totalValue: number;
  totalPnL: number;
  totalPnLPercentage: number;
  yieldToMaturity: number;
  duration: number;
  creditRiskScore: number;
  diversificationScore: number;
}

export interface BondHolding {
  bondId: string;
  bond: Bond;
  fractionalTokens: number;
  averagePurchasePrice: number;
  currentValue: number;
  unrealizedPnL: number;
  unrealizedPnLPercentage: number;
  nextCouponDate: Date;
  expectedCouponAmount: number;
  yieldToMaturity: number;
  duration: number;
}

export class PortfolioService {
  async getPortfolio(userId: string): Promise<Portfolio> {
    try {
      // In a real implementation, this would fetch from database
      const portfolio: Portfolio = {
        userId,
        bondHoldings: [],
        lpPositions: [],
        cashBalance: {
          stablecoin: 0,
          pendingSettlement: 0
        },
        riskMetrics: {
          totalValue: 0,
          diversificationScore: 0,
          creditRiskExposure: 0,
          durationRisk: 0
        }
      };

      return portfolio;
    } catch (error) {
      logger.error('Failed to get portfolio:', error);
      throw error;
    }
  }

  async calculatePortfolioMetrics(portfolio: Portfolio): Promise<PortfolioMetrics> {
    try {
      const totalValue = this.calculateTotalValue(portfolio);
      const totalPnL = this.calculateTotalPnL(portfolio);
      const totalPnLPercentage = totalValue > 0 ? (totalPnL / (totalValue - totalPnL)) * 100 : 0;
      
      const metrics: PortfolioMetrics = {
        totalValue,
        totalPnL,
        totalPnLPercentage,
        yieldToMaturity: this.calculateWeightedYTM(portfolio),
        duration: this.calculateWeightedDuration(portfolio),
        creditRiskScore: this.calculateCreditRiskScore(portfolio),
        diversificationScore: portfolio.riskMetrics.diversificationScore
      };

      return metrics;
    } catch (error) {
      logger.error('Failed to calculate portfolio metrics:', error);
      throw error;
    }
  }

  async getBondHoldings(userId: string): Promise<BondHolding[]> {
    try {
      const portfolio = await this.getPortfolio(userId);
      const holdings: BondHolding[] = [];

      for (const holding of portfolio.bondHoldings) {
        // In a real implementation, fetch bond details and current prices
        const bondHolding: BondHolding = {
          bondId: holding.bondId,
          bond: {} as Bond, // Would fetch from bond service
          fractionalTokens: holding.fractionalTokens,
          averagePurchasePrice: holding.averagePurchasePrice,
          currentValue: holding.currentValue,
          unrealizedPnL: holding.unrealizedPnL,
          unrealizedPnLPercentage: holding.currentValue > 0 ? 
            (holding.unrealizedPnL / (holding.currentValue - holding.unrealizedPnL)) * 100 : 0,
          nextCouponDate: holding.nextCouponDate,
          expectedCouponAmount: holding.expectedCouponAmount,
          yieldToMaturity: this.calculateYTM(holding),
          duration: this.calculateDuration(holding)
        };

        holdings.push(bondHolding);
      }

      return holdings;
    } catch (error) {
      logger.error('Failed to get bond holdings:', error);
      throw error;
    }
  }

  async updateHolding(userId: string, bondId: string, quantity: number, price: number): Promise<void> {
    try {
      // In a real implementation, this would update the database
      logger.info(`Updated holding for user ${userId}: ${bondId} - ${quantity} @ ${price}`);
    } catch (error) {
      logger.error('Failed to update holding:', error);
      throw error;
    }
  }

  async getTransactionHistory(userId: string, limit: number = 100): Promise<any[]> {
    try {
      // In a real implementation, fetch from database
      const transactions = [];
      return transactions;
    } catch (error) {
      logger.error('Failed to get transaction history:', error);
      throw error;
    }
  }

  async exportPortfolioReport(userId: string, format: 'csv' | 'pdf' = 'csv'): Promise<Buffer> {
    try {
      const portfolio = await this.getPortfolio(userId);
      const holdings = await this.getBondHoldings(userId);
      
      if (format === 'csv') {
        return this.generateCSVReport(portfolio, holdings);
      } else {
        return this.generatePDFReport(portfolio, holdings);
      }
    } catch (error) {
      logger.error('Failed to export portfolio report:', error);
      throw error;
    }
  }

  private calculateTotalValue(portfolio: Portfolio): number {
    return portfolio.bondHoldings.reduce((total, holding) => total + holding.currentValue, 0) +
           portfolio.lpPositions.reduce((total, position) => total + position.underlyingValue, 0) +
           portfolio.cashBalance.stablecoin;
  }

  private calculateTotalPnL(portfolio: Portfolio): number {
    return portfolio.bondHoldings.reduce((total, holding) => total + holding.unrealizedPnL, 0) +
           portfolio.lpPositions.reduce((total, position) => total + position.feesEarned - position.impermanentLoss, 0);
  }

  private calculateWeightedYTM(portfolio: Portfolio): number {
    const totalValue = this.calculateTotalValue(portfolio);
    if (totalValue === 0) return 0;

    let weightedYTM = 0;
    for (const holding of portfolio.bondHoldings) {
      const weight = holding.currentValue / totalValue;
      const ytm = this.calculateYTM(holding);
      weightedYTM += weight * ytm;
    }

    return weightedYTM;
  }

  private calculateWeightedDuration(portfolio: Portfolio): number {
    const totalValue = this.calculateTotalValue(portfolio);
    if (totalValue === 0) return 0;

    let weightedDuration = 0;
    for (const holding of portfolio.bondHoldings) {
      const weight = holding.currentValue / totalValue;
      const duration = this.calculateDuration(holding);
      weightedDuration += weight * duration;
    }

    return weightedDuration;
  }

  private calculateCreditRiskScore(portfolio: Portfolio): number {
    // Simplified credit risk calculation
    // In reality, this would use credit ratings and default probabilities
    return Math.random() * 100; // Placeholder
  }

  private calculateYTM(holding: any): number {
    // Simplified YTM calculation
    // In reality, this would use bond pricing formulas
    return Math.random() * 10; // Placeholder
  }

  private calculateDuration(holding: any): number {
    // Simplified duration calculation
    // In reality, this would use modified duration formulas
    return Math.random() * 5; // Placeholder
  }

  private generateCSVReport(portfolio: Portfolio, holdings: BondHolding[]): Buffer {
    const csvData = [
      'Bond ID,Quantity,Avg Price,Current Value,Unrealized PnL,YTM,Duration',
      ...holdings.map(h => 
        `${h.bondId},${h.fractionalTokens},${h.averagePurchasePrice},${h.currentValue},${h.unrealizedPnL},${h.yieldToMaturity},${h.duration}`
      )
    ].join('\n');

    return Buffer.from(csvData, 'utf-8');
  }

  private generatePDFReport(portfolio: Portfolio, holdings: BondHolding[]): Buffer {
    // Placeholder for PDF generation
    // In reality, would use a library like PDFKit
    return Buffer.from('PDF report placeholder', 'utf-8');
  }
}

export const portfolioService = new PortfolioService();