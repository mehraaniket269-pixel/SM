import { EventEmitter } from 'events';
import { logger } from '../utils/logger';
import { config } from '../config';

export interface MarketData {
  bondId: string;
  price: number;
  yield: number;
  spread: number;
  volume: number;
  timestamp: Date;
  bidPrice?: number;
  askPrice?: number;
  lastTrade?: {
    price: number;
    quantity: number;
    timestamp: Date;
  };
}

export interface YieldCurvePoint {
  maturity: number; // years
  yield: number;
  timestamp: Date;
}

export interface YieldCurve {
  sector: string;
  creditRating: string;
  points: YieldCurvePoint[];
  timestamp: Date;
}

export interface MarketDepth {
  bondId: string;
  bids: Array<{ price: number; quantity: number }>;
  asks: Array<{ price: number; quantity: number }>;
  timestamp: Date;
}

export class MarketDataService extends EventEmitter {
  private marketData: Map<string, MarketData> = new Map();
  private yieldCurves: Map<string, YieldCurve> = new Map();
  private marketDepth: Map<string, MarketDepth> = new Map();
  private updateInterval: NodeJS.Timeout | null = null;

  constructor() {
    super();
    this.startRealTimeUpdates();
  }

  async getMarketData(bondId: string): Promise<MarketData | null> {
    try {
      return this.marketData.get(bondId) || null;
    } catch (error) {
      logger.error('Failed to get market data:', error);
      throw error;
    }
  }

  async getAllMarketData(): Promise<MarketData[]> {
    try {
      return Array.from(this.marketData.values());
    } catch (error) {
      logger.error('Failed to get all market data:', error);
      throw error;
    }
  }

  async getYieldCurve(sector: string, creditRating: string): Promise<YieldCurve | null> {
    try {
      const key = `${sector}-${creditRating}`;
      return this.yieldCurves.get(key) || null;
    } catch (error) {
      logger.error('Failed to get yield curve:', error);
      throw error;
    }
  }

  async getAllYieldCurves(): Promise<YieldCurve[]> {
    try {
      return Array.from(this.yieldCurves.values());
    } catch (error) {
      logger.error('Failed to get all yield curves:', error);
      throw error;
    }
  }

  async getMarketDepth(bondId: string): Promise<MarketDepth | null> {
    try {
      return this.marketDepth.get(bondId) || null;
    } catch (error) {
      logger.error('Failed to get market depth:', error);
      throw error;
    }
  }

  async updateMarketData(bondId: string, data: Partial<MarketData>): Promise<void> {
    try {
      const existing = this.marketData.get(bondId);
      const updated: MarketData = {
        bondId,
        price: data.price || existing?.price || 0,
        yield: data.yield || existing?.yield || 0,
        spread: data.spread || existing?.spread || 0,
        volume: data.volume || existing?.volume || 0,
        timestamp: new Date(),
        bidPrice: data.bidPrice || existing?.bidPrice,
        askPrice: data.askPrice || existing?.askPrice,
        lastTrade: data.lastTrade || existing?.lastTrade
      };

      this.marketData.set(bondId, updated);
      this.emit('marketDataUpdate', updated);
      
      logger.debug(`Market data updated for bond ${bondId}`);
    } catch (error) {
      logger.error('Failed to update market data:', error);
      throw error;
    }
  }

  async updateYieldCurve(sector: string, creditRating: string, points: YieldCurvePoint[]): Promise<void> {
    try {
      const key = `${sector}-${creditRating}`;
      const yieldCurve: YieldCurve = {
        sector,
        creditRating,
        points,
        timestamp: new Date()
      };

      this.yieldCurves.set(key, yieldCurve);
      this.emit('yieldCurveUpdate', yieldCurve);
      
      logger.debug(`Yield curve updated for ${sector} ${creditRating}`);
    } catch (error) {
      logger.error('Failed to update yield curve:', error);
      throw error;
    }
  }

  async updateMarketDepth(bondId: string, bids: Array<{ price: number; quantity: number }>, asks: Array<{ price: number; quantity: number }>): Promise<void> {
    try {
      const depth: MarketDepth = {
        bondId,
        bids: bids.sort((a, b) => b.price - a.price), // Sort bids descending
        asks: asks.sort((a, b) => a.price - b.price), // Sort asks ascending
        timestamp: new Date()
      };

      this.marketDepth.set(bondId, depth);
      this.emit('marketDepthUpdate', depth);
      
      logger.debug(`Market depth updated for bond ${bondId}`);
    } catch (error) {
      logger.error('Failed to update market depth:', error);
      throw error;
    }
  }

  async getHistoricalData(bondId: string, startDate: Date, endDate: Date): Promise<MarketData[]> {
    try {
      // In a real implementation, this would fetch from a time-series database
      // For now, return mock historical data
      const historicalData: MarketData[] = [];
      const dayMs = 24 * 60 * 60 * 1000;
      
      for (let date = new Date(startDate); date <= endDate; date = new Date(date.getTime() + dayMs)) {
        historicalData.push({
          bondId,
          price: 100 + Math.random() * 10 - 5, // Mock price around 100
          yield: 3 + Math.random() * 2, // Mock yield 3-5%
          spread: 50 + Math.random() * 100, // Mock spread 50-150 bps
          volume: Math.floor(Math.random() * 1000000), // Mock volume
          timestamp: new Date(date)
        });
      }

      return historicalData;
    } catch (error) {
      logger.error('Failed to get historical data:', error);
      throw error;
    }
  }

  async calculateVolatility(bondId: string, days: number = 30): Promise<number> {
    try {
      const endDate = new Date();
      const startDate = new Date(endDate.getTime() - days * 24 * 60 * 60 * 1000);
      const historicalData = await this.getHistoricalData(bondId, startDate, endDate);

      if (historicalData.length < 2) return 0;

      // Calculate daily returns
      const returns: number[] = [];
      for (let i = 1; i < historicalData.length; i++) {
        const currentPrice = historicalData[i].price;
        const previousPrice = historicalData[i - 1].price;
        const dailyReturn = (currentPrice - previousPrice) / previousPrice;
        returns.push(dailyReturn);
      }

      // Calculate standard deviation (volatility)
      const mean = returns.reduce((sum, ret) => sum + ret, 0) / returns.length;
      const variance = returns.reduce((sum, ret) => sum + Math.pow(ret - mean, 2), 0) / returns.length;
      const volatility = Math.sqrt(variance) * Math.sqrt(252); // Annualized volatility

      return volatility;
    } catch (error) {
      logger.error('Failed to calculate volatility:', error);
      throw error;
    }
  }

  private startRealTimeUpdates(): void {
    // Simulate real-time market data updates
    this.updateInterval = setInterval(() => {
      this.simulateMarketDataUpdates();
    }, 5000); // Update every 5 seconds

    logger.info('Real-time market data updates started');
  }

  private simulateMarketDataUpdates(): void {
    // In a real implementation, this would connect to actual market data feeds
    const bondIds = ['BOND001', 'BOND002', 'BOND003', 'BOND004', 'BOND005'];
    
    bondIds.forEach(bondId => {
      const existing = this.marketData.get(bondId);
      const basePrice = existing?.price || 100;
      const baseYield = existing?.yield || 4;
      
      // Simulate small price movements
      const priceChange = (Math.random() - 0.5) * 0.5; // ±0.25 price movement
      const yieldChange = (Math.random() - 0.5) * 0.1; // ±0.05% yield movement
      
      this.updateMarketData(bondId, {
        price: Math.max(0, basePrice + priceChange),
        yield: Math.max(0, baseYield + yieldChange),
        spread: 50 + Math.random() * 100,
        volume: Math.floor(Math.random() * 100000),
        bidPrice: basePrice + priceChange - 0.05,
        askPrice: basePrice + priceChange + 0.05
      });
    });

    // Update yield curves
    this.updateYieldCurves();
  }

  private updateYieldCurves(): void {
    const sectors = ['Technology', 'Healthcare', 'Finance', 'Energy'];
    const ratings = ['AAA', 'AA', 'A', 'BBB'];
    
    sectors.forEach(sector => {
      ratings.forEach(rating => {
        const points: YieldCurvePoint[] = [];
        const maturities = [0.25, 0.5, 1, 2, 3, 5, 7, 10, 20, 30];
        
        maturities.forEach(maturity => {
          // Simple yield curve model: base rate + term premium + credit spread
          const baseRate = 2.5;
          const termPremium = Math.log(maturity + 1) * 0.5;
          const creditSpread = this.getCreditSpread(rating);
          const noise = (Math.random() - 0.5) * 0.1;
          
          points.push({
            maturity,
            yield: baseRate + termPremium + creditSpread + noise,
            timestamp: new Date()
          });
        });
        
        this.updateYieldCurve(sector, rating, points);
      });
    });
  }

  private getCreditSpread(rating: string): number {
    const spreads: { [key: string]: number } = {
      'AAA': 0.2,
      'AA': 0.4,
      'A': 0.8,
      'BBB': 1.5,
      'BB': 3.0,
      'B': 5.0
    };
    return spreads[rating] || 2.0;
  }

  stop(): void {
    if (this.updateInterval) {
      clearInterval(this.updateInterval);
      this.updateInterval = null;
      logger.info('Real-time market data updates stopped');
    }
  }
}

export const marketDataService = new MarketDataService();