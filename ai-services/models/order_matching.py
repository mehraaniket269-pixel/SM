"""
Order Matching Engine
AI-enhanced order matching beyond simple price-time priority
"""

import numpy as np
import pandas as pd
from typing import Dict, List, Optional, Tuple, Set
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from enum import Enum
import heapq
import logging

logger = logging.getLogger(__name__)

class OrderType(Enum):
    BUY = "BUY"
    SELL = "SELL"

class OrderStatus(Enum):
    PENDING = "PENDING"
    PARTIAL = "PARTIAL"
    FILLED = "FILLED"
    CANCELLED = "CANCELLED"

@dataclass
class Order:
    """Order representation"""
    id: str
    user_id: str
    bond_id: str
    order_type: OrderType
    quantity: float
    price: Optional[float]
    timestamp: datetime
    status: OrderStatus = OrderStatus.PENDING
    filled_quantity: float = 0.0
    remaining_quantity: float = field(init=False)
    priority_score: float = 0.0
    
    def __post_init__(self):
        self.remaining_quantity = self.quantity - self.filled_quantity

@dataclass
class UserProfile:
    """User trading profile for intelligent matching"""
    user_id: str
    risk_tolerance: str  # 'LOW', 'MEDIUM', 'HIGH'
    preferred_sectors: List[str]
    average_trade_size: float
    trading_frequency: float
    historical_performance: float
    liquidity_preference: str  # 'IMMEDIATE', 'PATIENT'

@dataclass
class Match:
    """Order match result"""
    buy_order_id: str
    sell_order_id: str
    quantity: float
    price: float
    timestamp: datetime
    match_quality: float

@dataclass
class OrderBook:
    """Order book for a specific bond"""
    bond_id: str
    buy_orders: List[Order] = field(default_factory=list)
    sell_orders: List[Order] = field(default_factory=list)
    recent_trades: List[Match] = field(default_factory=list)

class IntelligentOrderMatcher:
    """AI-enhanced order matching engine"""
    
    def __init__(self):
        self.order_books: Dict[str, OrderBook] = {}
        self.user_profiles: Dict[str, UserProfile] = {}
        self.dark_pool_interests: Dict[str, List[Dict]] = {}
        
    def add_order(self, order: Order) -> List[Match]:
        """Add order to book and attempt matching"""
        
        # Initialize order book if needed
        if order.bond_id not in self.order_books:
            self.order_books[order.bond_id] = OrderBook(bond_id=order.bond_id)
        
        order_book = self.order_books[order.bond_id]
        
        # Calculate priority score
        order.priority_score = self._calculate_priority_score(order)
        
        # Attempt to match order
        matches = self._match_order(order, order_book)
        
        # Add remaining quantity to order book
        if order.remaining_quantity > 0:
            if order.order_type == OrderType.BUY:
                self._insert_buy_order(order_book.buy_orders, order)
            else:
                self._insert_sell_order(order_book.sell_orders, order)
        
        # Check for dark pool opportunities
        self._check_dark_pool_opportunities(order)
        
        return matches
    
    def _calculate_priority_score(self, order: Order) -> float:
        """Calculate AI-enhanced priority score for order"""
        
        base_score = 1000.0
        
        # Price priority (most important)
        if order.price is not None:
            if order.order_type == OrderType.BUY:
                price_score = order.price  # Higher price = higher priority for buy
            else:
                price_score = 1000.0 - order.price  # Lower price = higher priority for sell
            base_score += price_score * 100
        
        # Time priority
        time_score = 1000.0 - (datetime.now() - order.timestamp).total_seconds() / 3600
        base_score += max(0, time_score)
        
        # User profile adjustments
        user_profile = self.user_profiles.get(order.user_id)
        if user_profile:
            # Reward consistent traders
            base_score += user_profile.historical_performance * 50
            
            # Prioritize patient traders for better execution
            if user_profile.liquidity_preference == 'PATIENT':
                base_score += 25
            
            # Size-based priority
            if order.quantity >= user_profile.average_trade_size * 2:
                base_score += 30  # Large orders get priority
        
        # Market making incentives
        if self._is_improving_spread(order):
            base_score += 100
        
        return base_score
    
    def _is_improving_spread(self, order: Order) -> bool:
        """Check if order improves bid-ask spread"""
        
        order_book = self.order_books.get(order.bond_id)
        if not order_book:
            return True  # First order always improves spread
        
        if order.order_type == OrderType.BUY and order_book.buy_orders:
            best_bid = max(o.price for o in order_book.buy_orders if o.price)
            return order.price and order.price > best_bid
        elif order.order_type == OrderType.SELL and order_book.sell_orders:
            best_ask = min(o.price for o in order_book.sell_orders if o.price)
            return order.price and order.price < best_ask
        
        return True
    
    def _match_order(self, incoming_order: Order, order_book: OrderBook) -> List[Match]:
        """Match incoming order against existing orders"""
        
        matches = []
        
        if incoming_order.order_type == OrderType.BUY:
            # Match against sell orders
            compatible_orders = self._find_compatible_sell_orders(incoming_order, order_book.sell_orders)
        else:
            # Match against buy orders
            compatible_orders = self._find_compatible_buy_orders(incoming_order, order_book.buy_orders)
        
        for existing_order in compatible_orders:
            if incoming_order.remaining_quantity <= 0:
                break
            
            # Determine match quantity and price
            match_quantity = min(incoming_order.remaining_quantity, existing_order.remaining_quantity)
            match_price = self._determine_match_price(incoming_order, existing_order)
            
            # Create match
            match = Match(
                buy_order_id=incoming_order.id if incoming_order.order_type == OrderType.BUY else existing_order.id,
                sell_order_id=existing_order.id if incoming_order.order_type == OrderType.BUY else incoming_order.id,
                quantity=match_quantity,
                price=match_price,
                timestamp=datetime.now(),
                match_quality=self._calculate_match_quality(incoming_order, existing_order)
            )
            
            matches.append(match)
            
            # Update order quantities
            incoming_order.filled_quantity += match_quantity
            incoming_order.remaining_quantity -= match_quantity
            existing_order.filled_quantity += match_quantity
            existing_order.remaining_quantity -= match_quantity
            
            # Update order statuses
            if incoming_order.remaining_quantity == 0:
                incoming_order.status = OrderStatus.FILLED
            else:
                incoming_order.status = OrderStatus.PARTIAL
            
            if existing_order.remaining_quantity == 0:
                existing_order.status = OrderStatus.FILLED
                # Remove filled order from book
                if existing_order.order_type == OrderType.BUY:
                    order_book.buy_orders.remove(existing_order)
                else:
                    order_book.sell_orders.remove(existing_order)
            else:
                existing_order.status = OrderStatus.PARTIAL
        
        # Add matches to recent trades
        order_book.recent_trades.extend(matches)
        
        # Keep only recent trades (last 100)
        if len(order_book.recent_trades) > 100:
            order_book.recent_trades = order_book.recent_trades[-100:]
        
        return matches
    
    def _find_compatible_sell_orders(self, buy_order: Order, sell_orders: List[Order]) -> List[Order]:
        """Find sell orders compatible with buy order"""
        
        compatible = []
        
        for sell_order in sell_orders:
            if sell_order.remaining_quantity <= 0:
                continue
            
            # Price compatibility
            if buy_order.price is None or sell_order.price is None:
                continue
            
            if buy_order.price >= sell_order.price:
                compatible.append(sell_order)
        
        # Sort by AI-enhanced priority
        compatible.sort(key=lambda o: self._get_matching_priority(buy_order, o), reverse=True)
        
        return compatible
    
    def _find_compatible_buy_orders(self, sell_order: Order, buy_orders: List[Order]) -> List[Order]:
        """Find buy orders compatible with sell order"""
        
        compatible = []
        
        for buy_order in buy_orders:
            if buy_order.remaining_quantity <= 0:
                continue
            
            # Price compatibility
            if buy_order.price is None or sell_order.price is None:
                continue
            
            if buy_order.price >= sell_order.price:
                compatible.append(buy_order)
        
        # Sort by AI-enhanced priority
        compatible.sort(key=lambda o: self._get_matching_priority(sell_order, o), reverse=True)
        
        return compatible
    
    def _get_matching_priority(self, order1: Order, order2: Order) -> float:
        """Calculate matching priority between two orders"""
        
        priority = order2.priority_score
        
        # User compatibility bonus
        user1_profile = self.user_profiles.get(order1.user_id)
        user2_profile = self.user_profiles.get(order2.user_id)
        
        if user1_profile and user2_profile:
            # Size compatibility
            size_ratio = min(order1.quantity, order2.quantity) / max(order1.quantity, order2.quantity)
            priority += size_ratio * 50
            
            # Risk tolerance compatibility
            if user1_profile.risk_tolerance == user2_profile.risk_tolerance:
                priority += 25
        
        return priority
    
    def _determine_match_price(self, order1: Order, order2: Order) -> float:
        """Determine execution price for matched orders"""
        
        # Use the price of the order that was placed first (price-time priority)
        if order1.timestamp < order2.timestamp:
            return order1.price
        else:
            return order2.price
    
    def _calculate_match_quality(self, order1: Order, order2: Order) -> float:
        """Calculate quality score for the match"""
        
        base_quality = 0.8
        
        # Size matching quality
        size_ratio = min(order1.quantity, order2.quantity) / max(order1.quantity, order2.quantity)
        quality = base_quality + (size_ratio * 0.2)
        
        # User profile compatibility
        user1_profile = self.user_profiles.get(order1.user_id)
        user2_profile = self.user_profiles.get(order2.user_id)
        
        if user1_profile and user2_profile:
            if user1_profile.risk_tolerance == user2_profile.risk_tolerance:
                quality += 0.05
        
        return min(1.0, quality)
    
    def _insert_buy_order(self, buy_orders: List[Order], order: Order):
        """Insert buy order maintaining price-priority order"""
        
        # Sort by priority score (highest first)
        buy_orders.append(order)
        buy_orders.sort(key=lambda o: o.priority_score, reverse=True)
    
    def _insert_sell_order(self, sell_orders: List[Order], order: Order):
        """Insert sell order maintaining price-priority order"""
        
        # Sort by priority score (highest first)
        sell_orders.append(order)
        sell_orders.sort(key=lambda o: o.priority_score, reverse=True)
    
    def _check_dark_pool_opportunities(self, order: Order):
        """Check for dark pool trading opportunities"""
        
        # Look for large orders that might benefit from dark pool execution
        if order.quantity >= 10000:  # Large order threshold
            
            # Store interest in dark pool
            if order.bond_id not in self.dark_pool_interests:
                self.dark_pool_interests[order.bond_id] = []
            
            interest = {
                'user_id': order.user_id,
                'order_type': order.order_type.value,
                'quantity': order.quantity,
                'price_range': (order.price * 0.98, order.price * 1.02) if order.price else None,
                'timestamp': datetime.now()
            }
            
            self.dark_pool_interests[order.bond_id].append(interest)
            
            # Clean old interests (older than 1 hour)
            cutoff_time = datetime.now() - timedelta(hours=1)
            self.dark_pool_interests[order.bond_id] = [
                i for i in self.dark_pool_interests[order.bond_id]
                if i['timestamp'] > cutoff_time
            ]
    
    def find_dark_pool_matches(self, bond_id: str) -> List[Dict]:
        """Find potential dark pool matches"""
        
        if bond_id not in self.dark_pool_interests:
            return []
        
        interests = self.dark_pool_interests[bond_id]
        potential_matches = []
        
        # Look for complementary interests
        for i, buy_interest in enumerate(interests):
            if buy_interest['order_type'] != 'BUY':
                continue
            
            for j, sell_interest in enumerate(interests):
                if i >= j or sell_interest['order_type'] != 'SELL':
                    continue
                
                # Check price compatibility
                if (buy_interest['price_range'] and sell_interest['price_range'] and
                    buy_interest['price_range'][0] <= sell_interest['price_range'][1] and
                    sell_interest['price_range'][0] <= buy_interest['price_range'][1]):
                    
                    potential_matches.append({
                        'buy_user': buy_interest['user_id'],
                        'sell_user': sell_interest['user_id'],
                        'quantity': min(buy_interest['quantity'], sell_interest['quantity']),
                        'price_range': (
                            max(buy_interest['price_range'][0], sell_interest['price_range'][0]),
                            min(buy_interest['price_range'][1], sell_interest['price_range'][1])
                        )
                    })
        
        return potential_matches
    
    def get_order_book(self, bond_id: str) -> Optional[OrderBook]:
        """Get order book for a bond"""
        return self.order_books.get(bond_id)
    
    def cancel_order(self, order_id: str, bond_id: str) -> bool:
        """Cancel an order"""
        
        order_book = self.order_books.get(bond_id)
        if not order_book:
            return False
        
        # Find and remove order
        for order_list in [order_book.buy_orders, order_book.sell_orders]:
            for order in order_list:
                if order.id == order_id:
                    order.status = OrderStatus.CANCELLED
                    order_list.remove(order)
                    return True
        
        return False
    
    def update_user_profile(self, user_profile: UserProfile):
        """Update user trading profile"""
        self.user_profiles[user_profile.user_id] = user_profile
    
    def get_market_depth(self, bond_id: str, levels: int = 5) -> Dict:
        """Get market depth for a bond"""
        
        order_book = self.order_books.get(bond_id)
        if not order_book:
            return {'bids': [], 'asks': []}
        
        # Aggregate orders by price level
        bid_levels = {}
        ask_levels = {}
        
        for order in order_book.buy_orders[:levels]:
            if order.price:
                if order.price not in bid_levels:
                    bid_levels[order.price] = 0
                bid_levels[order.price] += order.remaining_quantity
        
        for order in order_book.sell_orders[:levels]:
            if order.price:
                if order.price not in ask_levels:
                    ask_levels[order.price] = 0
                ask_levels[order.price] += order.remaining_quantity
        
        # Sort and format
        bids = [{'price': price, 'quantity': qty} for price, qty in 
                sorted(bid_levels.items(), reverse=True)]
        asks = [{'price': price, 'quantity': qty} for price, qty in 
                sorted(ask_levels.items())]
        
        return {'bids': bids, 'asks': asks}
    
    def get_spread_analysis(self, bond_id: str) -> Dict:
        """Analyze bid-ask spread for a bond"""
        
        order_book = self.order_books.get(bond_id)
        if not order_book or not order_book.buy_orders or not order_book.sell_orders:
            return {'spread': None, 'mid_price': None, 'spread_percentage': None}
        
        best_bid = max(o.price for o in order_book.buy_orders if o.price)
        best_ask = min(o.price for o in order_book.sell_orders if o.price)
        
        spread = best_ask - best_bid
        mid_price = (best_bid + best_ask) / 2
        spread_percentage = (spread / mid_price) * 100 if mid_price > 0 else 0
        
        return {
            'spread': spread,
            'mid_price': mid_price,
            'spread_percentage': spread_percentage,
            'best_bid': best_bid,
            'best_ask': best_ask
        }