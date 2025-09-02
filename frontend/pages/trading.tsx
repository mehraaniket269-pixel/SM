import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import { TrendingUp, TrendingDown, DollarSign, Activity } from 'lucide-react';

interface Bond {
  id: string;
  cusip: string;
  issuer: string;
  couponRate: number;
  maturityDate: string;
  creditRating: string;
  currentPrice: number;
  priceChange: number;
  volume: number;
  sector: string;
}

interface OrderBookEntry {
  price: number;
  quantity: number;
  orderCount: number;
}

interface OrderBook {
  bids: OrderBookEntry[];
  asks: OrderBookEntry[];
}

export default function Trading() {
  const [selectedBond, setSelectedBond] = useState<Bond | null>(null);
  const [orderBook, setOrderBook] = useState<OrderBook>({ bids: [], asks: [] });
  const [orderType, setOrderType] = useState<'BUY' | 'SELL'>('BUY');
  const [orderMethod, setOrderMethod] = useState<'MARKET' | 'LIMIT'>('LIMIT');
  const [quantity, setQuantity] = useState<string>('');
  const [price, setPrice] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);

  // Mock bond data
  const bonds: Bond[] = [
    {
      id: 'bond_1',
      cusip: 'AAPL4.5%25',
      issuer: 'Apple Inc.',
      couponRate: 4.5,
      maturityDate: '2025-12-15',
      creditRating: 'AA+',
      currentPrice: 102.45,
      priceChange: 0.75,
      volume: 2500000,
      sector: 'TECHNOLOGY'
    },
    {
      id: 'bond_2',
      cusip: 'MSFT3.8%27',
      issuer: 'Microsoft Corp.',
      couponRate: 3.8,
      maturityDate: '2027-06-30',
      creditRating: 'AAA',
      currentPrice: 98.20,
      priceChange: -0.35,
      volume: 1800000,
      sector: 'TECHNOLOGY'
    },
    {
      id: 'bond_3',
      cusip: 'JPM5.2%26',
      issuer: 'JPMorgan Chase',
      couponRate: 5.2,
      maturityDate: '2026-03-15',
      creditRating: 'A+',
      currentPrice: 104.80,
      priceChange: 1.20,
      volume: 3200000,
      sector: 'FINANCIALS'
    }
  ];

  useEffect(() => {
    if (selectedBond) {
      // Mock order book data
      setOrderBook({
        bids: [
          { price: selectedBond.currentPrice - 0.05, quantity: 1000, orderCount: 3 },
          { price: selectedBond.currentPrice - 0.10, quantity: 2500, orderCount: 5 },
          { price: selectedBond.currentPrice - 0.15, quantity: 1800, orderCount: 4 },
          { price: selectedBond.currentPrice - 0.20, quantity: 3200, orderCount: 7 },
          { price: selectedBond.currentPrice - 0.25, quantity: 900, orderCount: 2 }
        ],
        asks: [
          { price: selectedBond.currentPrice + 0.05, quantity: 800, orderCount: 2 },
          { price: selectedBond.currentPrice + 0.10, quantity: 1500, orderCount: 4 },
          { price: selectedBond.currentPrice + 0.15, quantity: 2200, orderCount: 6 },
          { price: selectedBond.currentPrice + 0.20, quantity: 1100, orderCount: 3 },
          { price: selectedBond.currentPrice + 0.25, quantity: 2800, orderCount: 8 }
        ]
      });
      setPrice(selectedBond.currentPrice.toFixed(2));
    }
  }, [selectedBond]);

  const handlePlaceOrder = async () => {
    if (!selectedBond || !quantity) return;

    setIsLoading(true);
    try {
      // Mock API call
      await new Promise(resolve => setTimeout(resolve, 1000));
      
      alert(`Order placed successfully!\n${orderType} ${quantity} units of ${selectedBond.issuer} at ${orderMethod === 'MARKET' ? 'market price' : `$${price}`}`);
      
      // Reset form
      setQuantity('');
      setPrice(selectedBond.currentPrice.toFixed(2));
    } catch (error) {
      alert('Failed to place order. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-secondary-50">
      <Head>
        <title>Trading - BondFlow Pro</title>
        <meta name="description" content="Trade corporate bonds with AI-powered insights" />
      </Head>

      {/* Navigation */}
      <nav className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <h1 className="text-2xl font-bold text-primary-600">BondFlow Pro</h1>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-sm text-secondary-600">Connected: 0x1234...5678</span>
              <div className="w-3 h-3 bg-green-400 rounded-full"></div>
            </div>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          
          {/* Bond List */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow">
              <div className="px-6 py-4 border-b border-secondary-200">
                <h2 className="text-lg font-semibold text-secondary-900">Available Bonds</h2>
              </div>
              <div className="divide-y divide-secondary-200">
                {bonds.map((bond) => (
                  <div
                    key={bond.id}
                    className={`p-4 cursor-pointer hover:bg-secondary-50 ${
                      selectedBond?.id === bond.id ? 'bg-primary-50 border-l-4 border-primary-500' : ''
                    }`}
                    onClick={() => setSelectedBond(bond)}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-medium text-secondary-900">{bond.issuer}</h3>
                        <p className="text-sm text-secondary-500">{bond.cusip}</p>
                        <p className="text-sm text-secondary-500">{bond.couponRate}% • {bond.creditRating}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-secondary-900">${bond.currentPrice}</p>
                        <div className={`flex items-center text-sm ${
                          bond.priceChange >= 0 ? 'text-green-600' : 'text-red-600'
                        }`}>
                          {bond.priceChange >= 0 ? (
                            <TrendingUp className="w-4 h-4 mr-1" />
                          ) : (
                            <TrendingDown className="w-4 h-4 mr-1" />
                          )}
                          {bond.priceChange >= 0 ? '+' : ''}{bond.priceChange}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Trading Interface */}
          <div className="lg:col-span-2 space-y-6">
            
            {/* Bond Details */}
            {selectedBond && (
              <div className="bg-white rounded-lg shadow">
                <div className="px-6 py-4 border-b border-secondary-200">
                  <div className="flex justify-between items-center">
                    <div>
                      <h2 className="text-xl font-semibold text-secondary-900">{selectedBond.issuer}</h2>
                      <p className="text-secondary-500">{selectedBond.cusip} • {selectedBond.sector}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-2xl font-bold text-secondary-900">${selectedBond.currentPrice}</p>
                      <div className={`flex items-center justify-end ${
                        selectedBond.priceChange >= 0 ? 'text-green-600' : 'text-red-600'
                      }`}>
                        {selectedBond.priceChange >= 0 ? (
                          <TrendingUp className="w-5 h-5 mr-1" />
                        ) : (
                          <TrendingDown className="w-5 h-5 mr-1" />
                        )}
                        {selectedBond.priceChange >= 0 ? '+' : ''}{selectedBond.priceChange} ({((selectedBond.priceChange / selectedBond.currentPrice) * 100).toFixed(2)}%)
                      </div>
                    </div>
                  </div>
                </div>
                <div className="px-6 py-4">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div>
                      <p className="text-sm text-secondary-500">Coupon Rate</p>
                      <p className="font-medium">{selectedBond.couponRate}%</p>
                    </div>
                    <div>
                      <p className="text-sm text-secondary-500">Maturity</p>
                      <p className="font-medium">{new Date(selectedBond.maturityDate).toLocaleDateString()}</p>
                    </div>
                    <div>
                      <p className="text-sm text-secondary-500">Credit Rating</p>
                      <p className="font-medium">{selectedBond.creditRating}</p>
                    </div>
                    <div>
                      <p className="text-sm text-secondary-500">24h Volume</p>
                      <p className="font-medium">${(selectedBond.volume / 1000000).toFixed(1)}M</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              
              {/* Order Book */}
              {selectedBond && (
                <div className="bg-white rounded-lg shadow">
                  <div className="px-6 py-4 border-b border-secondary-200">
                    <h3 className="text-lg font-semibold text-secondary-900">Order Book</h3>
                  </div>
                  <div className="p-6">
                    <div className="grid grid-cols-3 gap-4 text-sm font-medium text-secondary-500 mb-2">
                      <div>Price</div>
                      <div className="text-right">Quantity</div>
                      <div className="text-right">Orders</div>
                    </div>
                    
                    {/* Asks */}
                    <div className="space-y-1 mb-4">
                      {orderBook.asks.slice().reverse().map((ask, index) => (
                        <div key={index} className="grid grid-cols-3 gap-4 text-sm py-1">
                          <div className="text-red-600 font-medium">${ask.price.toFixed(2)}</div>
                          <div className="text-right">{ask.quantity.toLocaleString()}</div>
                          <div className="text-right text-secondary-500">{ask.orderCount}</div>
                        </div>
                      ))}
                    </div>
                    
                    {/* Spread */}
                    <div className="border-t border-b border-secondary-200 py-2 mb-4">
                      <div className="text-center text-sm text-secondary-500">
                        Spread: ${(orderBook.asks[0]?.price - orderBook.bids[0]?.price || 0).toFixed(2)}
                      </div>
                    </div>
                    
                    {/* Bids */}
                    <div className="space-y-1">
                      {orderBook.bids.map((bid, index) => (
                        <div key={index} className="grid grid-cols-3 gap-4 text-sm py-1">
                          <div className="text-green-600 font-medium">${bid.price.toFixed(2)}</div>
                          <div className="text-right">{bid.quantity.toLocaleString()}</div>
                          <div className="text-right text-secondary-500">{bid.orderCount}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Order Form */}
              <div className="bg-white rounded-lg shadow">
                <div className="px-6 py-4 border-b border-secondary-200">
                  <h3 className="text-lg font-semibold text-secondary-900">Place Order</h3>
                </div>
                <div className="p-6">
                  {!selectedBond ? (
                    <div className="text-center py-8">
                      <Activity className="w-12 h-12 text-secondary-300 mx-auto mb-4" />
                      <p className="text-secondary-500">Select a bond to start trading</p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Order Type */}
                      <div>
                        <label className="block text-sm font-medium text-secondary-700 mb-2">Order Type</label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            className={`px-4 py-2 rounded-md text-sm font-medium ${
                              orderType === 'BUY'
                                ? 'bg-green-100 text-green-800 border-2 border-green-300'
                                : 'bg-secondary-100 text-secondary-700 border-2 border-transparent'
                            }`}
                            onClick={() => setOrderType('BUY')}
                          >
                            Buy
                          </button>
                          <button
                            className={`px-4 py-2 rounded-md text-sm font-medium ${
                              orderType === 'SELL'
                                ? 'bg-red-100 text-red-800 border-2 border-red-300'
                                : 'bg-secondary-100 text-secondary-700 border-2 border-transparent'
                            }`}
                            onClick={() => setOrderType('SELL')}
                          >
                            Sell
                          </button>
                        </div>
                      </div>

                      {/* Order Method */}
                      <div>
                        <label className="block text-sm font-medium text-secondary-700 mb-2">Order Method</label>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            className={`px-4 py-2 rounded-md text-sm font-medium ${
                              orderMethod === 'MARKET'
                                ? 'bg-primary-100 text-primary-800 border-2 border-primary-300'
                                : 'bg-secondary-100 text-secondary-700 border-2 border-transparent'
                            }`}
                            onClick={() => setOrderMethod('MARKET')}
                          >
                            Market
                          </button>
                          <button
                            className={`px-4 py-2 rounded-md text-sm font-medium ${
                              orderMethod === 'LIMIT'
                                ? 'bg-primary-100 text-primary-800 border-2 border-primary-300'
                                : 'bg-secondary-100 text-secondary-700 border-2 border-transparent'
                            }`}
                            onClick={() => setOrderMethod('LIMIT')}
                          >
                            Limit
                          </button>
                        </div>
                      </div>

                      {/* Quantity */}
                      <div>
                        <label className="block text-sm font-medium text-secondary-700 mb-2">Quantity</label>
                        <input
                          type="number"
                          value={quantity}
                          onChange={(e) => setQuantity(e.target.value)}
                          className="w-full px-3 py-2 border border-secondary-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                          placeholder="Enter quantity"
                          min="1"
                        />
                      </div>

                      {/* Price (for limit orders) */}
                      {orderMethod === 'LIMIT' && (
                        <div>
                          <label className="block text-sm font-medium text-secondary-700 mb-2">Price ($)</label>
                          <input
                            type="number"
                            value={price}
                            onChange={(e) => setPrice(e.target.value)}
                            className="w-full px-3 py-2 border border-secondary-300 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                            placeholder="Enter price"
                            step="0.01"
                          />
                        </div>
                      )}

                      {/* Order Summary */}
                      {quantity && (
                        <div className="bg-secondary-50 rounded-md p-4">
                          <h4 className="font-medium text-secondary-900 mb-2">Order Summary</h4>
                          <div className="space-y-1 text-sm">
                            <div className="flex justify-between">
                              <span>Quantity:</span>
                              <span>{quantity} units</span>
                            </div>
                            <div className="flex justify-between">
                              <span>Price:</span>
                              <span>{orderMethod === 'MARKET' ? 'Market' : `$${price}`}</span>
                            </div>
                            {orderMethod === 'LIMIT' && price && (
                              <div className="flex justify-between font-medium">
                                <span>Total:</span>
                                <span>${(parseFloat(quantity) * parseFloat(price)).toFixed(2)}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Submit Button */}
                      <button
                        onClick={handlePlaceOrder}
                        disabled={!quantity || isLoading || (orderMethod === 'LIMIT' && !price)}
                        className={`w-full py-3 px-4 rounded-md font-medium ${
                          orderType === 'BUY'
                            ? 'bg-green-600 hover:bg-green-700 text-white'
                            : 'bg-red-600 hover:bg-red-700 text-white'
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                      >
                        {isLoading ? 'Placing Order...' : `${orderType} ${selectedBond.issuer}`}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}