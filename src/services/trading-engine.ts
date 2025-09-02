import { Order, OrderType, OrderStatus, Bond, User } from '../types';
import { logger } from '../utils/logger';
import { config } from '../config';
import axios from 'axios';

export interface OrderRequest {
  userId: string;
  bondId: string;
  type: 'BUY' | 'SELL';
  orderType: 'MARKET' | 'LIMIT' | 'STOP';
  quantity: number;
  price?: number;
  stopPrice?: number;
  expiresAt?: Date;
}

export interface OrderResponse {
  orderId: string;
  status: OrderStatus;
  message: string;
  matches?: Array<{
    matchId: string;
    quantity: number;
    price: number;
    counterpartyOrderId: string;
  }>;
}

export interface OrderBook {
  bondId: string;
  bids: Array<{
    price: number;
    quantity: number;
    orderCount: number;
  }>;
  asks: Array<{
    price: number;
    quantity: number;
    orderCount: number;
  }>;
  lastTrade?: {
    price: number;
    quantity: number;
    timestamp: Date;
  };
}

export interface Portfolio {
  userId: string;
  bondHoldings: Array<{
    bondId: string;
    quantity: number;
    averagePrice: number;
    currentValue: number;
    unrealizedPnL: number;
  }>;
  cashBalance: number;
  totalValue: number;
  pendingOrders: Order[];
}

export class TradingEngine {
  private orders: Map<string, Order> = new Map();
  private orderBooks: Map<string, Order[]> = new Map();
  private userPortfolios: Map<string, Portfolio> = new Map();
  private aiServiceUrl: string;

  constructor() {
    this.aiServiceUrl = process.env.AI_SERVICE_URL || 'http://localhost:8000';
  }

  /**
   * Place a new order
   */
  async placeOrder(orderRequest: OrderRequest): Promise<OrderResponse> {
    try {
      logger.info(`Placing order for user ${orderRequest.userId}`);

      // Validate order
      const validationResult = await this.validateOrder(orderRequest);
      if (!validationResult.isValid) {
        return {
          orderId: '',
          status: 'CANCELLED' as OrderStatus,
          message: validationResult.reason || 'Order validation failed'
        };
      }

      // Create order
      const order: Order = {
        id: this.generateOrderId(),
        userId: orderRequest.userId,
        bondId: orderRequest.bondId,
        type: orderRequest.type,
        orderType: orderRequest.orderType,
        quantity: orderRequest.quantity,
        price: orderRequest.price,
        stopPrice: orderRequest.stopPrice,
        status: 'PENDING' as OrderStatus,
        createdAt: new Date(),
        expiresAt: orderRequest.expiresAt
      };

      // Get AI price suggestions for limit orders
      if (orderRequest.orderType === 'LIMIT' && !orderRequest.price) {
        const aiSuggestion = await this.getAIPriceSuggestion(orderRequest.bondId);
        if (aiSuggestion) {
          order.aiSuggestions = aiSuggestion;
          order.price = aiSuggestion.recommendedPrice;
        }
      }

      // Store order
      this.orders.set(order.id, order);

      // Submit to AI matching engine
      const matchingResult = await this.submitToAIEngine(order);

      // Update order status based on matching result
      if (matchingResult.matches && matchingResult.matches.length > 0) {
        order.status = matchingResult.remaining_quantity > 0 ? 'PARTIAL' as OrderStatus : 'FILLED' as OrderStatus;
        
        // Process matches
        await this.processMatches(order, matchingResult.matches);
      }

      // Add to order book if not fully filled
      if (order.status === 'PENDING' || order.status === 'PARTIAL') {
        this.addToOrderBook(order);
      }

      return {
        orderId: order.id,
        status: order.status,
        message: 'Order placed successfully',
        matches: matchingResult.matches?.map(match => ({
          matchId: `${match.buy_order_id}-${match.sell_order_id}`,
          quantity: match.quantity,
          price: match.price,
          counterpartyOrderId: order.type === 'BUY' ? match.sell_order_id : match.buy_order_id
        }))
      };

    } catch (error) {
      logger.error('Order placement failed:', error);
      return {
        orderId: '',
        status: 'CANCELLED' as OrderStatus,
        message: `Order placement failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  /**
   * Cancel an existing order
   */
  async cancelOrder(orderId: string, userId: string): Promise<boolean> {
    try {
      const order = this.orders.get(orderId);
      if (!order) {
        logger.warn(`Order ${orderId} not found`);
        return false;
      }

      if (order.userId !== userId) {
        logger.warn(`User ${userId} attempted to cancel order ${orderId} belonging to ${order.userId}`);
        return false;
      }

      if (order.status === 'FILLED' || order.status === 'CANCELLED') {
        logger.warn(`Cannot cancel order ${orderId} with status ${order.status}`);
        return false;
      }

      // Update order status
      order.status = 'CANCELLED' as OrderStatus;

      // Remove from order book
      this.removeFromOrderBook(order);

      logger.info(`Order ${orderId} cancelled successfully`);
      return true;

    } catch (error) {
      logger.error(`Failed to cancel order ${orderId}:`, error);
      return false;
    }
  }

  /**
   * Get order book for a bond
   */
  async getOrderBook(bondId: string): Promise<OrderBook> {
    try {
      // Get order book from AI service
      const response = await axios.get(`${this.aiServiceUrl}/api/v1/order-book/${bondId}`);
      const aiOrderBook = response.data;

      // Get market depth
      const depthResponse = await axios.get(`${this.aiServiceUrl}/api/v1/market-depth/${bondId}`);
      const marketDepth = depthResponse.data;

      return {
        bondId,
        bids: marketDepth.bids || [],
        asks: marketDepth.asks || [],
        lastTrade: this.getLastTrade(bondId)
      };

    } catch (error) {
      logger.error(`Failed to get order book for ${bondId}:`, error);
      return {
        bondId,
        bids: [],
        asks: []
      };
    }
  }

  /**
   * Get user portfolio
   */
  async getPortfolio(userId: string): Promise<Portfolio> {
    try {
      let portfolio = this.userPortfolios.get(userId);
      
      if (!portfolio) {
        portfolio = {
          userId,
          bondHoldings: [],
          cashBalance: 100000, // Default $100k
          totalValue: 100000,
          pendingOrders: []
        };
        this.userPortfolios.set(userId, portfolio);
      }

      // Update with current prices and pending orders
      await this.updatePortfolioValues(portfolio);
      
      return portfolio;

    } catch (error) {
      logger.error(`Failed to get portfolio for user ${userId}:`, error);
      throw error;
    }
  }

  /**
   * Execute AMM trade
   */
  async executeAMMTrade(request: {
    userId: string;
    bondId: string;
    type: 'BUY' | 'SELL';
    quantity: number;
    maxSlippage: number;
  }): Promise<{
    success: boolean;
    executedPrice?: number;
    executedQuantity?: number;
    slippage?: number;
    message: string;
  }> {
    try {
      logger.info(`Executing AMM trade for user ${request.userId}`);

      // Validate user has sufficient balance/holdings
      const portfolio = await this.getPortfolio(request.userId);
      
      if (request.type === 'SELL') {
        const holding = portfolio.bondHoldings.find(h => h.bondId === request.bondId);
        if (!holding || holding.quantity < request.quantity) {
          return {
            success: false,
            message: 'Insufficient bond holdings'
          };
        }
      } else {
        // For buy orders, estimate required cash (simplified)
        const estimatedCost = request.quantity * 100; // Assume $100 per bond unit
        if (portfolio.cashBalance < estimatedCost) {
          return {
            success: false,
            message: 'Insufficient cash balance'
          };
        }
      }

      // In a real implementation, this would interact with AMM smart contracts
      // For now, simulate AMM execution
      const executedPrice = 100 + (Math.random() - 0.5) * 2; // Simulate price around $100
      const slippage = Math.abs(executedPrice - 100) / 100;

      if (slippage > request.maxSlippage) {
        return {
          success: false,
          message: `Slippage ${(slippage * 100).toFixed(2)}% exceeds maximum ${(request.maxSlippage * 100).toFixed(2)}%`
        };
      }

      // Update portfolio
      await this.updatePortfolioFromTrade(request.userId, {
        bondId: request.bondId,
        type: request.type,
        quantity: request.quantity,
        price: executedPrice
      });

      return {
        success: true,
        executedPrice,
        executedQuantity: request.quantity,
        slippage,
        message: 'AMM trade executed successfully'
      };

    } catch (error) {
      logger.error('AMM trade execution failed:', error);
      return {
        success: false,
        message: `AMM trade failed: ${error instanceof Error ? error.message : 'Unknown error'}`
      };
    }
  }

  /**
   * Private helper methods
   */

  private async validateOrder(orderRequest: OrderRequest): Promise<{
    isValid: boolean;
    reason?: string;
  }> {
    // Basic validation
    if (orderRequest.quantity <= 0) {
      return { isValid: false, reason: 'Quantity must be positive' };
    }

    if (orderRequest.quantity < config.trading.minOrderSize) {
      return { isValid: false, reason: `Minimum order size is ${config.trading.minOrderSize}` };
    }

    if (orderRequest.quantity > config.trading.maxOrderSize) {
      return { isValid: false, reason: `Maximum order size is ${config.trading.maxOrderSize}` };
    }

    if (orderRequest.orderType === 'LIMIT' && !orderRequest.price) {
      return { isValid: false, reason: 'Limit orders require a price' };
    }

    if (orderRequest.orderType === 'STOP' && !orderRequest.stopPrice) {
      return { isValid: false, reason: 'Stop orders require a stop price' };
    }

    // Check user portfolio for sell orders
    if (orderRequest.type === 'SELL') {
      const portfolio = await this.getPortfolio(orderRequest.userId);
      const holding = portfolio.bondHoldings.find(h => h.bondId === orderRequest.bondId);
      
      if (!holding || holding.quantity < orderRequest.quantity) {
        return { isValid: false, reason: 'Insufficient bond holdings' };
      }
    }

    // Check cash balance for buy orders (simplified)
    if (orderRequest.type === 'BUY') {
      const portfolio = await this.getPortfolio(orderRequest.userId);
      const estimatedCost = orderRequest.quantity * (orderRequest.price || 100);
      
      if (portfolio.cashBalance < estimatedCost) {
        return { isValid: false, reason: 'Insufficient cash balance' };
      }
    }

    return { isValid: true };
  }

  private async getAIPriceSuggestion(bondId: string): Promise<{
    recommendedPrice: number;
    confidence: number;
    reasoning: string;
  } | null> {
    try {
      // This would call the AI service for price discovery
      // For now, return a mock suggestion
      return {
        recommendedPrice: 100 + (Math.random() - 0.5) * 10,
        confidence: 0.8,
        reasoning: 'Based on current market conditions and yield curve analysis'
      };
    } catch (error) {
      logger.error('Failed to get AI price suggestion:', error);
      return null;
    }
  }

  private async submitToAIEngine(order: Order): Promise<{
    order_id: string;
    status: string;
    matches: Array<{
      buy_order_id: string;
      sell_order_id: string;
      quantity: number;
      price: number;
      match_quality: number;
    }>;
    remaining_quantity: number;
  }> {
    try {
      const response = await axios.post(`${this.aiServiceUrl}/api/v1/order-matching`, {
        id: order.id,
        user_id: order.userId,
        bond_id: order.bondId,
        order_type: order.type,
        quantity: order.quantity,
        price: order.price
      });

      return response.data;
    } catch (error) {
      logger.error('Failed to submit order to AI engine:', error);
      return {
        order_id: order.id,
        status: 'PENDING',
        matches: [],
        remaining_quantity: order.quantity
      };
    }
  }

  private async processMatches(order: Order, matches: Array<{
    buy_order_id: string;
    sell_order_id: string;
    quantity: number;
    price: number;
    match_quality: number;
  }>): Promise<void> {
    for (const match of matches) {
      // Update portfolios for both parties
      const buyOrderId = match.buy_order_id;
      const sellOrderId = match.sell_order_id;
      
      const buyOrder = this.orders.get(buyOrderId);
      const sellOrder = this.orders.get(sellOrderId);

      if (buyOrder && sellOrder) {
        // Update buyer portfolio
        await this.updatePortfolioFromTrade(buyOrder.userId, {
          bondId: order.bondId,
          type: 'BUY',
          quantity: match.quantity,
          price: match.price
        });

        // Update seller portfolio
        await this.updatePortfolioFromTrade(sellOrder.userId, {
          bondId: order.bondId,
          type: 'SELL',
          quantity: match.quantity,
          price: match.price
        });

        logger.info(`Processed match: ${match.quantity} bonds at $${match.price}`);
      }
    }
  }

  private addToOrderBook(order: Order): void {
    if (!this.orderBooks.has(order.bondId)) {
      this.orderBooks.set(order.bondId, []);
    }
    
    const orderBook = this.orderBooks.get(order.bondId)!;
    orderBook.push(order);
    
    // Sort order book (buy orders by price desc, sell orders by price asc)
    orderBook.sort((a, b) => {
      if (a.type === 'BUY' && b.type === 'BUY') {
        return (b.price || 0) - (a.price || 0);
      } else if (a.type === 'SELL' && b.type === 'SELL') {
        return (a.price || 0) - (b.price || 0);
      }
      return a.type === 'BUY' ? -1 : 1;
    });
  }

  private removeFromOrderBook(order: Order): void {
    const orderBook = this.orderBooks.get(order.bondId);
    if (orderBook) {
      const index = orderBook.findIndex(o => o.id === order.id);
      if (index !== -1) {
        orderBook.splice(index, 1);
      }
    }
  }

  private getLastTrade(bondId: string): { price: number; quantity: number; timestamp: Date } | undefined {
    // This would typically come from a database or cache
    // For now, return undefined
    return undefined;
  }

  private async updatePortfolioValues(portfolio: Portfolio): Promise<void> {
    // Update current values of bond holdings
    for (const holding of portfolio.bondHoldings) {
      // In a real implementation, this would fetch current market prices
      holding.currentValue = holding.quantity * 100; // Assume $100 per bond
      holding.unrealizedPnL = holding.currentValue - (holding.quantity * holding.averagePrice);
    }

    // Update total portfolio value
    portfolio.totalValue = portfolio.cashBalance + 
      portfolio.bondHoldings.reduce((sum, holding) => sum + holding.currentValue, 0);

    // Update pending orders
    portfolio.pendingOrders = Array.from(this.orders.values())
      .filter(order => order.userId === portfolio.userId && 
                      (order.status === 'PENDING' || order.status === 'PARTIAL'));
  }

  private async updatePortfolioFromTrade(userId: string, trade: {
    bondId: string;
    type: 'BUY' | 'SELL';
    quantity: number;
    price: number;
  }): Promise<void> {
    const portfolio = await this.getPortfolio(userId);
    
    if (trade.type === 'BUY') {
      // Add to bond holdings
      let holding = portfolio.bondHoldings.find(h => h.bondId === trade.bondId);
      if (!holding) {
        holding = {
          bondId: trade.bondId,
          quantity: 0,
          averagePrice: 0,
          currentValue: 0,
          unrealizedPnL: 0
        };
        portfolio.bondHoldings.push(holding);
      }

      // Update average price
      const totalCost = (holding.quantity * holding.averagePrice) + (trade.quantity * trade.price);
      const totalQuantity = holding.quantity + trade.quantity;
      holding.averagePrice = totalCost / totalQuantity;
      holding.quantity = totalQuantity;

      // Deduct cash
      portfolio.cashBalance -= trade.quantity * trade.price;

    } else {
      // Remove from bond holdings
      const holding = portfolio.bondHoldings.find(h => h.bondId === trade.bondId);
      if (holding) {
        holding.quantity -= trade.quantity;
        
        // Remove holding if quantity is zero
        if (holding.quantity <= 0) {
          const index = portfolio.bondHoldings.indexOf(holding);
          portfolio.bondHoldings.splice(index, 1);
        }

        // Add cash
        portfolio.cashBalance += trade.quantity * trade.price;
      }
    }

    // Update portfolio values
    await this.updatePortfolioValues(portfolio);
  }

  private generateOrderId(): string {
    return `order_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}