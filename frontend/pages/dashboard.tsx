import React, { useState, useEffect } from 'react';
import Head from 'next/head';

interface Bond {
  id: string;
  issuer: string;
  faceValue: number;
  couponRate: number;
  maturityDate: string;
  creditRating: string;
  sector: string;
  currentPrice: number;
  yield: number;
  description: string;
}

interface MarketData {
  totalMarketCap: number;
  totalVolume24h: number;
  activeBonds: number;
  averageYield: number;
  topSectors: Array<{name: string; volume: number; yield: number}>;
  priceMovement: {up: number; down: number; unchanged: number};
}

interface Portfolio {
  totalValue: number;
  totalPnL: number;
  totalPnLPercentage: number;
  bondCount: number;
  averageYield: number;
  riskScore: number;
  holdings: Array<{
    bondId: string;
    issuer: string;
    quantity: number;
    value: number;
    pnl: number;
    pnlPercentage: number;
  }>;
}

const Dashboard: React.FC = () => {
  const [bonds, setBonds] = useState<Bond[]>([]);
  const [marketData, setMarketData] = useState<MarketData | null>(null);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [selectedBond, setSelectedBond] = useState<Bond | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('market');

  const API_BASE = 'http://localhost:3002/api/v1';

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [bondsRes, marketRes, portfolioRes] = await Promise.all([
        fetch(`${API_BASE}/bonds`),
        fetch(`${API_BASE}/market-data`),
        fetch(`${API_BASE}/portfolio`)
      ]);

      const bondsData = await bondsRes.json();
      const marketDataRes = await marketRes.json();
      const portfolioData = await portfolioRes.json();

      setBonds(bondsData.data.bonds);
      setMarketData(marketDataRes.data);
      setPortfolio(portfolioData.data);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2
    }).format(amount);
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('en-US').format(num);
  };

  const getRatingColor = (rating: string) => {
    if (rating.startsWith('AAA') || rating.startsWith('AA')) return 'text-green-600 bg-green-100';
    if (rating.startsWith('A')) return 'text-blue-600 bg-blue-100';
    if (rating.startsWith('BBB')) return 'text-yellow-600 bg-yellow-100';
    return 'text-red-600 bg-red-100';
  };

  const getSectorColor = (sector: string) => {
    const colors = {
      'Technology': 'bg-blue-500',
      'Financial': 'bg-green-500',
      'Healthcare': 'bg-purple-500',
      'Automotive': 'bg-red-500',
      'E-commerce': 'bg-orange-500'
    };
    return colors[sector as keyof typeof colors] || 'bg-gray-500';
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-xl text-gray-600">Loading BondFlow Pro...</p>
        </div>
      </div>
    );
  }

  return (
    <>
      <Head>
        <title>BondFlow Pro - AI-Powered Bond Trading Platform</title>
        <meta name="description" content="Professional DeFi bond trading with AI-powered insights" />
      </Head>

      <div className="min-h-screen bg-gray-50">
        {/* Header */}
        <header className="bg-white shadow-sm border-b">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between items-center h-16">
              <div className="flex items-center">
                <h1 className="text-2xl font-bold text-gray-900">
                  <span className="text-blue-600">Bond</span>Flow Pro
                </h1>
                <span className="ml-2 px-2 py-1 text-xs bg-green-100 text-green-800 rounded-full">
                  LIVE
                </span>
              </div>
              <div className="flex items-center space-x-4">
                <button className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors">
                  Connect Wallet
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Navigation Tabs */}
        <div className="bg-white border-b">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <nav className="flex space-x-8">
              {[
                { id: 'market', label: 'Market Overview', icon: '📊' },
                { id: 'bonds', label: 'Bond Trading', icon: '💰' },
                { id: 'portfolio', label: 'Portfolio', icon: '💼' },
                { id: 'analytics', label: 'Analytics', icon: '📈' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <span className="mr-2">{tab.icon}</span>
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Market Overview Tab */}
          {activeTab === 'market' && marketData && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="bg-white p-6 rounded-xl shadow-sm border">
                  <div className="flex items-center">
                    <div className="p-2 bg-blue-100 rounded-lg">
                      <span className="text-2xl">💰</span>
                    </div>
                    <div className="ml-4">
                      <p className="text-sm font-medium text-gray-600">Total Market Cap</p>
                      <p className="text-2xl font-bold text-gray-900">
                        ${formatNumber(marketData.totalMarketCap / 1000000)}M
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border">
                  <div className="flex items-center">
                    <div className="p-2 bg-green-100 rounded-lg">
                      <span className="text-2xl">📈</span>
                    </div>
                    <div className="ml-4">
                      <p className="text-sm font-medium text-gray-600">24h Volume</p>
                      <p className="text-2xl font-bold text-gray-900">
                        ${formatNumber(marketData.totalVolume24h / 1000000)}M
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border">
                  <div className="flex items-center">
                    <div className="p-2 bg-purple-100 rounded-lg">
                      <span className="text-2xl">🏢</span>
                    </div>
                    <div className="ml-4">
                      <p className="text-sm font-medium text-gray-600">Active Bonds</p>
                      <p className="text-2xl font-bold text-gray-900">
                        {formatNumber(marketData.activeBonds)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border">
                  <div className="flex items-center">
                    <div className="p-2 bg-yellow-100 rounded-lg">
                      <span className="text-2xl">📊</span>
                    </div>
                    <div className="ml-4">
                      <p className="text-sm font-medium text-gray-600">Avg Yield</p>
                      <p className="text-2xl font-bold text-gray-900">
                        {marketData.averageYield.toFixed(2)}%
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Top Sectors */}
              <div className="bg-white p-6 rounded-xl shadow-sm border">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Top Performing Sectors</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {marketData.topSectors.map((sector, index) => (
                    <div key={sector.name} className="p-4 bg-gray-50 rounded-lg">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-medium text-gray-900">{sector.name}</p>
                          <p className="text-sm text-gray-600">
                            Volume: ${formatNumber(sector.volume / 1000000)}M
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-bold text-green-600">
                            {sector.yield.toFixed(2)}%
                          </p>
                          <p className="text-xs text-gray-500">Yield</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Bond Trading Tab */}
          {activeTab === 'bonds' && (
            <div className="space-y-6">
              <div className="flex justify-between items-center">
                <h2 className="text-2xl font-bold text-gray-900">Available Bonds</h2>
                <div className="flex space-x-2">
                  <select className="border border-gray-300 rounded-lg px-3 py-2">
                    <option>All Sectors</option>
                    <option>Technology</option>
                    <option>Financial</option>
                    <option>Healthcare</option>
                  </select>
                  <select className="border border-gray-300 rounded-lg px-3 py-2">
                    <option>All Ratings</option>
                    <option>AAA</option>
                    <option>AA</option>
                    <option>A</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
                {bonds.map((bond) => (
                  <div
                    key={bond.id}
                    className="bg-white p-6 rounded-xl shadow-sm border hover:shadow-md transition-shadow cursor-pointer"
                    onClick={() => setSelectedBond(bond)}
                  >
                    <div className="flex justify-between items-start mb-4">
                      <div>
                        <h3 className="text-lg font-semibold text-gray-900">{bond.issuer}</h3>
                        <p className="text-sm text-gray-600">{bond.id}</p>
                      </div>
                      <div className="flex space-x-2">
                        <span className={`px-2 py-1 text-xs rounded-full ${getRatingColor(bond.creditRating)}`}>
                          {bond.creditRating}
                        </span>
                        <span className={`px-2 py-1 text-xs rounded-full text-white ${getSectorColor(bond.sector)}`}>
                          {bond.sector}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2 mb-4">
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Current Price:</span>
                        <span className="font-medium">{formatCurrency(bond.currentPrice)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Yield:</span>
                        <span className="font-medium text-green-600">{bond.yield.toFixed(2)}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Coupon Rate:</span>
                        <span className="font-medium">{bond.couponRate.toFixed(2)}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Maturity:</span>
                        <span className="font-medium">{new Date(bond.maturityDate).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <div className="flex space-x-2">
                      <button className="flex-1 bg-green-600 text-white py-2 px-4 rounded-lg hover:bg-green-700 transition-colors">
                        Buy
                      </button>
                      <button className="flex-1 bg-red-600 text-white py-2 px-4 rounded-lg hover:bg-red-700 transition-colors">
                        Sell
                      </button>
                      <button className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                        📊
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Portfolio Tab */}
          {activeTab === 'portfolio' && portfolio && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="bg-white p-6 rounded-xl shadow-sm border">
                  <div className="flex items-center">
                    <div className="p-2 bg-blue-100 rounded-lg">
                      <span className="text-2xl">💼</span>
                    </div>
                    <div className="ml-4">
                      <p className="text-sm font-medium text-gray-600">Total Value</p>
                      <p className="text-2xl font-bold text-gray-900">
                        {formatCurrency(portfolio.totalValue)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border">
                  <div className="flex items-center">
                    <div className="p-2 bg-green-100 rounded-lg">
                      <span className="text-2xl">📈</span>
                    </div>
                    <div className="ml-4">
                      <p className="text-sm font-medium text-gray-600">Total P&L</p>
                      <p className={`text-2xl font-bold ${portfolio.totalPnL >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {formatCurrency(portfolio.totalPnL)}
                      </p>
                      <p className={`text-sm ${portfolio.totalPnL >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {portfolio.totalPnLPercentage >= 0 ? '+' : ''}{portfolio.totalPnLPercentage.toFixed(2)}%
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border">
                  <div className="flex items-center">
                    <div className="p-2 bg-purple-100 rounded-lg">
                      <span className="text-2xl">🏢</span>
                    </div>
                    <div className="ml-4">
                      <p className="text-sm font-medium text-gray-600">Bond Count</p>
                      <p className="text-2xl font-bold text-gray-900">
                        {portfolio.bondCount}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border">
                  <div className="flex items-center">
                    <div className="p-2 bg-yellow-100 rounded-lg">
                      <span className="text-2xl">⚡</span>
                    </div>
                    <div className="ml-4">
                      <p className="text-sm font-medium text-gray-600">Avg Yield</p>
                      <p className="text-2xl font-bold text-gray-900">
                        {portfolio.averageYield.toFixed(2)}%
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Holdings */}
              <div className="bg-white rounded-xl shadow-sm border">
                <div className="p-6 border-b">
                  <h3 className="text-lg font-semibold text-gray-900">Your Holdings</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Bond
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Quantity
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Value
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          P&L
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {portfolio.holdings.map((holding) => (
                        <tr key={holding.bondId} className="hover:bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div>
                              <div className="text-sm font-medium text-gray-900">{holding.issuer}</div>
                              <div className="text-sm text-gray-500">{holding.bondId}</div>
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {holding.quantity}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                            {formatCurrency(holding.value)}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className={`text-sm font-medium ${holding.pnl >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                              {formatCurrency(holding.pnl)}
                            </div>
                            <div className={`text-xs ${holding.pnl >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                              {holding.pnlPercentage >= 0 ? '+' : ''}{holding.pnlPercentage.toFixed(2)}%
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                            <button className="text-blue-600 hover:text-blue-900 mr-3">Trade</button>
                            <button className="text-gray-600 hover:text-gray-900">Details</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Analytics Tab */}
          {activeTab === 'analytics' && (
            <div className="space-y-6">
              <div className="bg-white p-6 rounded-xl shadow-sm border">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">Market Analytics</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div>
                    <h4 className="font-medium text-gray-900 mb-2">Sector Allocation</h4>
                    <div className="space-y-2">
                      {[
                        { sector: 'Technology', percentage: 35, color: 'bg-blue-500' },
                        { sector: 'Financial', percentage: 25, color: 'bg-green-500' },
                        { sector: 'Healthcare', percentage: 20, color: 'bg-purple-500' },
                        { sector: 'Automotive', percentage: 20, color: 'bg-red-500' }
                      ].map((item) => (
                        <div key={item.sector} className="flex items-center">
                          <div className={`w-4 h-4 rounded ${item.color} mr-3`}></div>
                          <div className="flex-1 flex justify-between">
                            <span className="text-sm text-gray-600">{item.sector}</span>
                            <span className="text-sm font-medium">{item.percentage}%</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h4 className="font-medium text-gray-900 mb-2">Performance Metrics</h4>
                    <div className="space-y-3">
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Sharpe Ratio</span>
                        <span className="text-sm font-medium">1.24</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Volatility</span>
                        <span className="text-sm font-medium">8.5%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Max Drawdown</span>
                        <span className="text-sm font-medium">-3.2%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm text-gray-600">Beta</span>
                        <span className="text-sm font-medium">0.85</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default Dashboard;