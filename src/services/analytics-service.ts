import { marketDataService, MarketData, YieldCurve } from './market-data-service';
import { portfolioService } from './portfolio-service';
import { logger } from '../utils/logger';

export interface BondPerformanceMetrics {
  bondId: string;
  totalReturn: number;
  yieldToMaturity: number;
  duration: number;
  convexity: number;
  volatility: number;
  sharpeRatio: number;
  maxDrawdown: number;
  beta: number;
}

export interface SectorAnalysis {
  sector: string;
  averageYield: number;
  averageSpread: number;
  totalVolume: number;
  priceChange24h: number;
  volatility: number;
  bondCount: number;
}

export interface MarketSummary {
  totalMarketValue: number;
  totalVolume24h: number;
  averageYield: number;
  averageSpread: number;
  topPerformers: Array<{ bondId: string; return: number }>;
  bottomPerformers: Array<{ bondId: string; return: number }>;
  sectorBreakdown: SectorAnalysis[];
}

export interface RiskMetrics {
  valueAtRisk: number; // 95% VaR
  expectedShortfall: number; // Conditional VaR
  portfolioVolatility: number;
  correlationMatrix: number[][];
  stressTestResults: {
    interestRateShock: number;
    creditSpreadWidening: number;
    liquidityCrisis: number;
  };
}

export class AnalyticsService {
  async getBondPerformanceMetrics(bondId: string): Promise<BondPerformanceMetrics> {
    try {
      const marketData = await marketDataService.getMarketData(bondId);
      if (!marketData) {
        throw new Error(`Market data not found for bond ${bondId}`);
      }

      const historicalData = await marketDataService.getHistoricalData(
        bondId,
        new Date(Date.now() - 365 * 24 * 60 * 60 * 1000), // 1 year ago
        new Date()
      );

      const volatility = await marketDataService.calculateVolatility(bondId, 30);
      
      const metrics: BondPerformanceMetrics = {
        bondId,
        totalReturn: this.calculateTotalReturn(historicalData),
        yieldToMaturity: marketData.yield,
        duration: this.calculateDuration(bondId, marketData),
        convexity: this.calculateConvexity(bondId, marketData),
        volatility,
        sharpeRatio: this.calculateSharpeRatio(historicalData, volatility),
        maxDrawdown: this.calculateMaxDrawdown(historicalData),
        beta: this.calculateBeta(historicalData)
      };

      return metrics;
    } catch (error) {
      logger.error('Failed to get bond performance metrics:', error);
      throw error;
    }
  }

  async getSectorAnalysis(): Promise<SectorAnalysis[]> {
    try {
      const allMarketData = await marketDataService.getAllMarketData();
      const sectorMap = new Map<string, MarketData[]>();

      // Group bonds by sector (simplified - in reality would fetch from bond metadata)
      allMarketData.forEach(data => {
        const sector = this.getBondSector(data.bondId); // Mock function
        if (!sectorMap.has(sector)) {
          sectorMap.set(sector, []);
        }
        sectorMap.get(sector)!.push(data);
      });

      const sectorAnalyses: SectorAnalysis[] = [];
      
      for (const [sector, bonds] of sectorMap.entries()) {
        const analysis: SectorAnalysis = {
          sector,
          averageYield: bonds.reduce((sum, bond) => sum + bond.yield, 0) / bonds.length,
          averageSpread: bonds.reduce((sum, bond) => sum + bond.spread, 0) / bonds.length,
          totalVolume: bonds.reduce((sum, bond) => sum + bond.volume, 0),
          priceChange24h: this.calculateSectorPriceChange(bonds),
          volatility: await this.calculateSectorVolatility(bonds),
          bondCount: bonds.length
        };
        
        sectorAnalyses.push(analysis);
      }

      return sectorAnalyses;
    } catch (error) {
      logger.error('Failed to get sector analysis:', error);
      throw error;
    }
  }

  async getMarketSummary(): Promise<MarketSummary> {
    try {
      const allMarketData = await marketDataService.getAllMarketData();
      const sectorAnalysis = await this.getSectorAnalysis();
      
      const totalMarketValue = allMarketData.reduce((sum, bond) => sum + (bond.price * bond.volume), 0);
      const totalVolume24h = allMarketData.reduce((sum, bond) => sum + bond.volume, 0);
      const averageYield = allMarketData.reduce((sum, bond) => sum + bond.yield, 0) / allMarketData.length;
      const averageSpread = allMarketData.reduce((sum, bond) => sum + bond.spread, 0) / allMarketData.length;

      // Calculate top and bottom performers
      const performances = await Promise.all(
        allMarketData.map(async bond => ({
          bondId: bond.bondId,
          return: await this.calculateDailyReturn(bond.bondId)
        }))
      );

      const topPerformers = performances
        .sort((a, b) => b.return - a.return)
        .slice(0, 5);
      
      const bottomPerformers = performances
        .sort((a, b) => a.return - b.return)
        .slice(0, 5);

      const summary: MarketSummary = {
        totalMarketValue,
        totalVolume24h,
        averageYield,
        averageSpread,
        topPerformers,
        bottomPerformers,
        sectorBreakdown: sectorAnalysis
      };

      return summary;
    } catch (error) {
      logger.error('Failed to get market summary:', error);
      throw error;
    }
  }

  async calculatePortfolioRiskMetrics(userId: string): Promise<RiskMetrics> {
    try {
      const portfolio = await portfolioService.getPortfolio(userId);
      const holdings = await portfolioService.getBondHoldings(userId);

      // Calculate Value at Risk (95% confidence)
      const portfolioReturns = await this.getPortfolioReturns(userId, 252); // 1 year of daily returns
      const sortedReturns = portfolioReturns.sort((a, b) => a - b);
      const varIndex = Math.floor(sortedReturns.length * 0.05);
      const valueAtRisk = Math.abs(sortedReturns[varIndex]);

      // Calculate Expected Shortfall (Conditional VaR)
      const tailReturns = sortedReturns.slice(0, varIndex);
      const expectedShortfall = Math.abs(tailReturns.reduce((sum, ret) => sum + ret, 0) / tailReturns.length);

      // Calculate portfolio volatility
      const portfolioVolatility = this.calculateStandardDeviation(portfolioReturns) * Math.sqrt(252);

      // Calculate correlation matrix
      const correlationMatrix = await this.calculateCorrelationMatrix(holdings.map(h => h.bondId));

      // Stress test scenarios
      const stressTestResults = {
        interestRateShock: await this.stressTestInterestRate(userId, 0.02), // 200 bps shock
        creditSpreadWidening: await this.stressTestCreditSpreads(userId, 1.0), // 100 bps widening
        liquidityCrisis: await this.stressTestLiquidity(userId, 0.3) // 30% liquidity haircut
      };

      const riskMetrics: RiskMetrics = {
        valueAtRisk,
        expectedShortfall,
        portfolioVolatility,
        correlationMatrix,
        stressTestResults
      };

      return riskMetrics;
    } catch (error) {
      logger.error('Failed to calculate portfolio risk metrics:', error);
      throw error;
    }
  }

  async generateYieldCurveAnalysis(sector: string, creditRating: string): Promise<any> {
    try {
      const yieldCurve = await marketDataService.getYieldCurve(sector, creditRating);
      if (!yieldCurve) {
        throw new Error(`Yield curve not found for ${sector} ${creditRating}`);
      }

      const analysis = {
        curve: yieldCurve,
        slope: this.calculateYieldCurveSlope(yieldCurve),
        curvature: this.calculateYieldCurveCurvature(yieldCurve),
        level: this.calculateYieldCurveLevel(yieldCurve),
        steepening: await this.calculateYieldCurveSteepening(sector, creditRating),
        keyRateDurations: this.calculateKeyRateDurations(yieldCurve)
      };

      return analysis;
    } catch (error) {
      logger.error('Failed to generate yield curve analysis:', error);
      throw error;
    }
  }

  // Private helper methods
  private calculateTotalReturn(historicalData: MarketData[]): number {
    if (historicalData.length < 2) return 0;
    const firstPrice = historicalData[0].price;
    const lastPrice = historicalData[historicalData.length - 1].price;
    return (lastPrice - firstPrice) / firstPrice;
  }

  private calculateDuration(bondId: string, marketData: MarketData): number {
    // Simplified duration calculation
    // In reality, would use modified duration formula with cash flows
    return 5.0 + Math.random() * 3.0; // Mock duration 5-8 years
  }

  private calculateConvexity(bondId: string, marketData: MarketData): number {
    // Simplified convexity calculation
    return 25.0 + Math.random() * 15.0; // Mock convexity
  }

  private calculateSharpeRatio(historicalData: MarketData[], volatility: number): number {
    const returns = this.calculateReturns(historicalData);
    const averageReturn = returns.reduce((sum, ret) => sum + ret, 0) / returns.length;
    const riskFreeRate = 0.02; // Assume 2% risk-free rate
    return volatility > 0 ? (averageReturn - riskFreeRate) / volatility : 0;
  }

  private calculateMaxDrawdown(historicalData: MarketData[]): number {
    let maxDrawdown = 0;
    let peak = historicalData[0]?.price || 0;

    for (const data of historicalData) {
      if (data.price > peak) {
        peak = data.price;
      }
      const drawdown = (peak - data.price) / peak;
      if (drawdown > maxDrawdown) {
        maxDrawdown = drawdown;
      }
    }

    return maxDrawdown;
  }

  private calculateBeta(historicalData: MarketData[]): number {
    // Simplified beta calculation against market index
    // In reality, would correlate with bond market index
    return 0.8 + Math.random() * 0.4; // Mock beta 0.8-1.2
  }

  private calculateReturns(historicalData: MarketData[]): number[] {
    const returns: number[] = [];
    for (let i = 1; i < historicalData.length; i++) {
      const currentPrice = historicalData[i].price;
      const previousPrice = historicalData[i - 1].price;
      returns.push((currentPrice - previousPrice) / previousPrice);
    }
    return returns;
  }

  private getBondSector(bondId: string): string {
    // Mock sector assignment
    const sectors = ['Technology', 'Healthcare', 'Finance', 'Energy', 'Utilities'];
    return sectors[bondId.charCodeAt(bondId.length - 1) % sectors.length];
  }

  private calculateSectorPriceChange(bonds: MarketData[]): number {
    // Mock 24h price change calculation
    return (Math.random() - 0.5) * 2; // ±1% change
  }

  private async calculateSectorVolatility(bonds: MarketData[]): Promise<number> {
    // Calculate average volatility for sector
    const volatilities = await Promise.all(
      bonds.map(bond => marketDataService.calculateVolatility(bond.bondId, 30))
    );
    return volatilities.reduce((sum, vol) => sum + vol, 0) / volatilities.length;
  }

  private async calculateDailyReturn(bondId: string): Promise<number> {
    const endDate = new Date();
    const startDate = new Date(endDate.getTime() - 24 * 60 * 60 * 1000);
    const data = await marketDataService.getHistoricalData(bondId, startDate, endDate);
    
    if (data.length < 2) return 0;
    return (data[data.length - 1].price - data[0].price) / data[0].price;
  }

  private async getPortfolioReturns(userId: string, days: number): Promise<number[]> {
    // Mock portfolio returns calculation
    const returns: number[] = [];
    for (let i = 0; i < days; i++) {
      returns.push((Math.random() - 0.5) * 0.02); // ±1% daily returns
    }
    return returns;
  }

  private calculateStandardDeviation(returns: number[]): number {
    const mean = returns.reduce((sum, ret) => sum + ret, 0) / returns.length;
    const variance = returns.reduce((sum, ret) => sum + Math.pow(ret - mean, 2), 0) / returns.length;
    return Math.sqrt(variance);
  }

  private async calculateCorrelationMatrix(bondIds: string[]): Promise<number[][]> {
    // Mock correlation matrix
    const matrix: number[][] = [];
    for (let i = 0; i < bondIds.length; i++) {
      matrix[i] = [];
      for (let j = 0; j < bondIds.length; j++) {
        if (i === j) {
          matrix[i][j] = 1.0;
        } else {
          matrix[i][j] = Math.random() * 0.8 + 0.1; // Correlation 0.1-0.9
        }
      }
    }
    return matrix;
  }

  private async stressTestInterestRate(userId: string, shockSize: number): Promise<number> {
    // Mock interest rate stress test
    return -shockSize * 5; // Assume 5% loss per 100bps rate increase
  }

  private async stressTestCreditSpreads(userId: string, wideningSize: number): Promise<number> {
    // Mock credit spread stress test
    return -wideningSize * 3; // Assume 3% loss per 100bps spread widening
  }

  private async stressTestLiquidity(userId: string, haircut: number): Promise<number> {
    // Mock liquidity stress test
    return -haircut; // Direct haircut to portfolio value
  }

  private calculateYieldCurveSlope(yieldCurve: YieldCurve): number {
    const shortEnd = yieldCurve.points.find(p => p.maturity <= 2)?.yield || 0;
    const longEnd = yieldCurve.points.find(p => p.maturity >= 10)?.yield || 0;
    return longEnd - shortEnd;
  }

  private calculateYieldCurveCurvature(yieldCurve: YieldCurve): number {
    // Simplified curvature calculation
    const short = yieldCurve.points.find(p => p.maturity <= 2)?.yield || 0;
    const medium = yieldCurve.points.find(p => p.maturity >= 5 && p.maturity <= 7)?.yield || 0;
    const long = yieldCurve.points.find(p => p.maturity >= 10)?.yield || 0;
    return medium - (short + long) / 2;
  }

  private calculateYieldCurveLevel(yieldCurve: YieldCurve): number {
    return yieldCurve.points.reduce((sum, point) => sum + point.yield, 0) / yieldCurve.points.length;
  }

  private async calculateYieldCurveSteepening(sector: string, creditRating: string): Promise<number> {
    // Mock steepening calculation (would compare to historical data)
    return Math.random() * 0.2 - 0.1; // ±10bps steepening
  }

  private calculateKeyRateDurations(yieldCurve: YieldCurve): { [maturity: string]: number } {
    // Mock key rate durations
    const durations: { [maturity: string]: number } = {};
    yieldCurve.points.forEach(point => {
      durations[`${point.maturity}Y`] = Math.random() * 2;
    });
    return durations;
  }
}

export const analyticsService = new AnalyticsService();  as
ync getMarketOverview(startDate?: Date, endDate?: Date, period?: string): Promise<any> {
    try {
      const now = new Date();
      const start = startDate || new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      const end = endDate || now;

      return {
        totalMarketCap: 1500000000, // $1.5B
        totalVolume24h: 25000000, // $25M
        activeBonds: 150,
        averageYield: 4.25,
        topSectors: [
          { name: 'Corporate', volume: 12000000, yield: 4.5 },
          { name: 'Government', volume: 8000000, yield: 3.8 },
          { name: 'Municipal', volume: 5000000, yield: 4.1 }
        ],
        priceMovement: {
          up: 65,
          down: 35,
          unchanged: 50
        },
        period: { start, end }
      };
    } catch (error) {
      logger.error('Failed to get market overview:', error);
      throw error;
    }
  }

  async compareBondPerformance(criteria: any): Promise<any> {
    try {
      const { bondIds, sector, creditRating, maturityRange } = criteria;
      
      // Mock comparison data
      const bonds = bondIds?.map((id: string) => ({
        bondId: id,
        currentYield: 3.5 + Math.random() * 2,
        ytm: 4.0 + Math.random() * 2,
        duration: 5 + Math.random() * 10,
        performance30d: (Math.random() - 0.5) * 10,
        volatility: Math.random() * 5,
        volume24h: Math.random() * 1000000
      })) || [];

      return {
        bonds,
        summary: {
          bestPerformer: bonds[0]?.bondId,
          worstPerformer: bonds[bonds.length - 1]?.bondId,
          averageYield: bonds.reduce((sum: number, b: any) => sum + b.currentYield, 0) / bonds.length,
          correlationMatrix: bonds.map(() => bonds.map(() => Math.random()))
        },
        criteria: { sector, creditRating, maturityRange }
      };
    } catch (error) {
      logger.error('Failed to compare bond performance:', error);
      throw error;
    }
  }

  async getSectorPerformance(startDate?: Date, endDate?: Date, period?: string): Promise<any> {
    try {
      const sectors = ['Corporate', 'Government', 'Municipal', 'High Yield', 'Investment Grade'];
      
      return sectors.map(sector => ({
        sector,
        totalVolume: Math.random() * 10000000,
        averageYield: 3 + Math.random() * 3,
        performance: (Math.random() - 0.5) * 15,
        bondCount: Math.floor(Math.random() * 50) + 10,
        marketCap: Math.random() * 500000000,
        topBonds: Array.from({ length: 3 }, (_, i) => ({
          bondId: `${sector.toLowerCase()}-bond-${i + 1}`,
          yield: 3 + Math.random() * 3,
          volume: Math.random() * 1000000
        }))
      }));
    } catch (error) {
      logger.error('Failed to get sector performance:', error);
      throw error;
    }
  }

  async getYieldCurveAnalytics(sector?: string, creditRating?: string): Promise<any> {
    try {
      const maturities = [0.25, 0.5, 1, 2, 3, 5, 7, 10, 20, 30];
      const baseYield = 3.0;
      
      return {
        sector: sector || 'All',
        creditRating: creditRating || 'All',
        curve: maturities.map(maturity => ({
          maturity,
          yield: baseYield + Math.log(maturity + 1) * 0.5 + Math.random() * 0.2,
          spread: Math.random() * 0.5
        })),
        analytics: {
          steepness: Math.random() * 2,
          curvature: Math.random() * 0.5,
          level: baseYield + Math.random() * 0.5,
          volatility: Math.random() * 0.3
        },
        lastUpdated: new Date()
      };
    } catch (error) {
      logger.error('Failed to get yield curve analytics:', error);
      throw error;
    }
  }

  async getVolumeAnalytics(startDate?: Date, endDate?: Date, period?: string): Promise<any> {
    try {
      const days = 30;
      const dailyVolumes = Array.from({ length: days }, (_, i) => ({
        date: new Date(Date.now() - (days - i) * 24 * 60 * 60 * 1000),
        volume: Math.random() * 5000000,
        trades: Math.floor(Math.random() * 1000) + 100
      }));

      const totalVolume = dailyVolumes.reduce((sum, day) => sum + day.volume, 0);
      const averageVolume = totalVolume / days;

      return {
        dailyVolumes,
        summary: {
          totalVolume,
          averageVolume,
          peakVolume: Math.max(...dailyVolumes.map(d => d.volume)),
          totalTrades: dailyVolumes.reduce((sum, day) => sum + day.trades, 0),
          averageTradeSize: totalVolume / dailyVolumes.reduce((sum, day) => sum + day.trades, 0)
        },
        trends: {
          volumeGrowth: (Math.random() - 0.5) * 20,
          tradeCountGrowth: (Math.random() - 0.5) * 15
        }
      };
    } catch (error) {
      logger.error('Failed to get volume analytics:', error);
      throw error;
    }
  }

  async getLiquidityAnalytics(bondId?: string, poolId?: string): Promise<any> {
    try {
      return {
        bondId,
        poolId,
        metrics: {
          bidAskSpread: Math.random() * 0.5,
          marketDepth: Math.random() * 1000000,
          turnoverRatio: Math.random() * 0.3,
          impactCost: Math.random() * 0.1,
          liquidityScore: Math.random() * 100
        },
        historical: Array.from({ length: 30 }, (_, i) => ({
          date: new Date(Date.now() - (30 - i) * 24 * 60 * 60 * 1000),
          spread: Math.random() * 0.5,
          depth: Math.random() * 1000000
        }))
      };
    } catch (error) {
      logger.error('Failed to get liquidity analytics:', error);
      throw error;
    }
  }

  async getRiskAnalytics(startDate?: Date, endDate?: Date, period?: string): Promise<any> {
    try {
      return {
        marketRisk: {
          var95: Math.random() * 0.05, // 5% VaR
          var99: Math.random() * 0.08, // 8% VaR
          expectedShortfall: Math.random() * 0.1,
          volatility: Math.random() * 0.15
        },
        creditRisk: {
          averageRating: 'BBB+',
          concentrationRisk: Math.random() * 0.3,
          defaultProbability: Math.random() * 0.02,
          recoveryRate: 0.4 + Math.random() * 0.4
        },
        liquidityRisk: {
          liquidityRatio: Math.random() * 0.8,
          fundingRisk: Math.random() * 0.2,
          marketImpact: Math.random() * 0.05
        },
        operationalRisk: {
          systemUptime: 0.995 + Math.random() * 0.004,
          errorRate: Math.random() * 0.001,
          processingDelay: Math.random() * 100 // milliseconds
        }
      };
    } catch (error) {
      logger.error('Failed to get risk analytics:', error);
      throw error;
    }
  }

  async getCorrelationAnalysis(bondIds: string[], period: string): Promise<any> {
    try {
      const correlationMatrix = bondIds.map(id1 => 
        bondIds.map(id2 => id1 === id2 ? 1 : Math.random() * 2 - 1)
      );

      return {
        bondIds,
        period,
        correlationMatrix,
        summary: {
          averageCorrelation: correlationMatrix.flat().reduce((sum, val) => sum + Math.abs(val), 0) / (bondIds.length * bondIds.length),
          highestCorrelation: Math.max(...correlationMatrix.flat()),
          lowestCorrelation: Math.min(...correlationMatrix.flat().filter(val => val !== 1))
        },
        clusters: [
          { bonds: bondIds.slice(0, Math.ceil(bondIds.length / 2)), avgCorrelation: Math.random() },
          { bonds: bondIds.slice(Math.ceil(bondIds.length / 2)), avgCorrelation: Math.random() }
        ]
      };
    } catch (error) {
      logger.error('Failed to get correlation analysis:', error);
      throw error;
    }
  }

  async getPortfolioAnalytics(userId: string, startDate?: Date, endDate?: Date, period?: string): Promise<any> {
    try {
      return {
        userId,
        period: { startDate, endDate },
        performance: {
          totalReturn: (Math.random() - 0.5) * 20,
          annualizedReturn: (Math.random() - 0.5) * 15,
          volatility: Math.random() * 10,
          sharpeRatio: Math.random() * 2,
          maxDrawdown: Math.random() * 0.15
        },
        allocation: {
          bySector: [
            { sector: 'Corporate', percentage: 40 + Math.random() * 20 },
            { sector: 'Government', percentage: 30 + Math.random() * 20 },
            { sector: 'Municipal', percentage: 20 + Math.random() * 15 }
          ],
          byRating: [
            { rating: 'AAA', percentage: 25 + Math.random() * 15 },
            { rating: 'AA', percentage: 30 + Math.random() * 15 },
            { rating: 'A', percentage: 25 + Math.random() * 15 },
            { rating: 'BBB', percentage: 20 + Math.random() * 10 }
          ],
          byMaturity: [
            { range: '0-2 years', percentage: 20 + Math.random() * 15 },
            { range: '2-5 years', percentage: 35 + Math.random() * 15 },
            { range: '5-10 years', percentage: 30 + Math.random() * 15 },
            { range: '10+ years', percentage: 15 + Math.random() * 10 }
          ]
        },
        riskMetrics: {
          beta: 0.8 + Math.random() * 0.4,
          trackingError: Math.random() * 0.05,
          informationRatio: Math.random() * 1.5,
          concentrationRisk: Math.random() * 0.3
        }
      };
    } catch (error) {
      logger.error('Failed to get portfolio analytics:', error);
      throw error;
    }
  }

  async getMarketSentiment(sector?: string, timeframe?: string): Promise<any> {
    try {
      return {
        sector: sector || 'Overall',
        timeframe: timeframe || '24h',
        sentiment: {
          score: Math.random() * 2 - 1, // -1 to 1
          label: ['Very Bearish', 'Bearish', 'Neutral', 'Bullish', 'Very Bullish'][Math.floor(Math.random() * 5)],
          confidence: Math.random()
        },
        indicators: {
          priceAction: Math.random() * 2 - 1,
          volumeFlow: Math.random() * 2 - 1,
          yieldMovement: Math.random() * 2 - 1,
          spreadChanges: Math.random() * 2 - 1
        },
        socialSentiment: {
          mentions: Math.floor(Math.random() * 1000),
          positiveRatio: Math.random(),
          trendingTopics: ['yield curve', 'credit spreads', 'liquidity']
        }
      };
    } catch (error) {
      logger.error('Failed to get market sentiment:', error);
      throw error;
    }
  }

  async getPredictiveAnalytics(bondId: string, horizon: string): Promise<any> {
    try {
      const days = horizon === '7d' ? 7 : horizon === '30d' ? 30 : 90;
      const predictions = Array.from({ length: days }, (_, i) => ({
        date: new Date(Date.now() + (i + 1) * 24 * 60 * 60 * 1000),
        predictedPrice: 100 + (Math.random() - 0.5) * 10,
        confidence: 0.6 + Math.random() * 0.3,
        volatility: Math.random() * 0.05
      }));

      return {
        bondId,
        horizon,
        predictions,
        model: {
          name: 'LSTM Neural Network',
          accuracy: 0.75 + Math.random() * 0.2,
          lastTrained: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000)
        },
        scenarios: {
          bullish: { probability: 0.3, expectedReturn: 0.08 },
          neutral: { probability: 0.4, expectedReturn: 0.03 },
          bearish: { probability: 0.3, expectedReturn: -0.05 }
        }
      };
    } catch (error) {
      logger.error('Failed to get predictive analytics:', error);
      throw error;
    }
  }

  async runStressTest(scenarios: any[], portfolioId?: string): Promise<any> {
    try {
      const results = scenarios.map(scenario => ({
        scenario: scenario.name,
        description: scenario.description,
        impact: {
          portfolioValue: (Math.random() - 0.5) * 30, // -15% to +15%
          worstBond: (Math.random() - 0.8) * 50, // Up to -40%
          bestBond: (Math.random() - 0.2) * 20, // Up to +16%
          liquidityImpact: Math.random() * 0.5,
          timeToRecover: Math.floor(Math.random() * 365) + 30 // 30-395 days
        },
        riskMetrics: {
          var95: Math.random() * 0.15,
          expectedShortfall: Math.random() * 0.2,
          probabilityOfLoss: Math.random() * 0.8
        }
      }));

      return {
        portfolioId,
        scenarios: results,
        summary: {
          worstCaseScenario: results.reduce((worst, current) => 
            current.impact.portfolioValue < worst.impact.portfolioValue ? current : worst
          ),
          averageImpact: results.reduce((sum, r) => sum + r.impact.portfolioValue, 0) / results.length,
          resilience: Math.random() * 100 // 0-100 score
        },
        recommendations: [
          'Consider diversifying across more sectors',
          'Reduce concentration in high-risk bonds',
          'Increase liquidity buffer for stress scenarios'
        ]
      };
    } catch (error) {
      logger.error('Failed to run stress test:', error);
      throw error;
    }
  }

  async generateCustomReport(reportConfig: any): Promise<any> {
    try {
      const { reportType, parameters, format } = reportConfig;
      
      return {
        reportId: `report_${Date.now()}`,
        type: reportType,
        parameters,
        format,
        data: {
          // This would contain the actual report data based on configuration
          summary: 'Custom report generated successfully',
          charts: ['performance_chart', 'allocation_chart', 'risk_chart'],
          tables: ['holdings_table', 'transactions_table'],
          metrics: {
            totalValue: Math.random() * 10000000,
            performance: (Math.random() - 0.5) * 20,
            riskScore: Math.random() * 100
          }
        },
        generatedAt: new Date(),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) // 7 days
      };
    } catch (error) {
      logger.error('Failed to generate custom report:', error);
      throw error;
    }
  }

  async exportAnalyticsData(dataType: string, format: string, filters?: any): Promise<string> {
    try {
      // Mock data for export
      const data = [
        { bondId: 'BOND001', yield: 4.5, price: 102.5, volume: 1000000 },
        { bondId: 'BOND002', yield: 3.8, price: 98.2, volume: 750000 },
        { bondId: 'BOND003', yield: 5.2, price: 105.1, volume: 1250000 }
      ];

      if (format === 'csv') {
        const headers = Object.keys(data[0]).join(',');
        const rows = data.map(row => Object.values(row).join(','));
        return [headers, ...rows].join('\n');
      } else {
        return JSON.stringify(data, null, 2);
      }
    } catch (error) {
      logger.error('Failed to export analytics data:', error);
      throw error;
    }
  }
}

export const analyticsService = new AnalyticsService();