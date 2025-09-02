"""
Price Discovery Service
AI-powered fair value estimation for corporate bonds
"""

import numpy as np
import pandas as pd
from typing import Dict, List, Optional, Tuple
from dataclasses import dataclass
from datetime import datetime, timedelta
import joblib
from sklearn.ensemble import RandomForestRegressor, GradientBoostingRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error, r2_score
import logging

logger = logging.getLogger(__name__)

@dataclass
class BondFeatures:
    """Bond characteristics for price prediction"""
    cusip: str
    face_value: float
    coupon_rate: float
    maturity_date: datetime
    issue_date: datetime
    credit_rating: str
    sector: str
    issuer_name: str
    payment_frequency: str
    
@dataclass
class MarketData:
    """Market data for price discovery"""
    treasury_yield_curve: Dict[str, float]  # tenor -> yield
    credit_spreads: Dict[str, float]  # rating -> spread
    sector_spreads: Dict[str, float]  # sector -> spread
    volatility_index: float
    recent_trades: List[Dict]
    
@dataclass
class PriceEstimate:
    """AI-generated price estimate"""
    fair_value: float
    confidence: float
    reasoning: str
    price_range: Tuple[float, float]
    factors: Dict[str, float]

class PriceDiscoveryModel:
    """AI model for bond price discovery"""
    
    def __init__(self):
        self.model = None
        self.scaler = StandardScaler()
        self.feature_columns = [
            'coupon_rate', 'time_to_maturity', 'duration', 'credit_score',
            'sector_spread', 'treasury_yield', 'volatility', 'liquidity_score'
        ]
        self.is_trained = False
        
    def _extract_features(self, bond: BondFeatures, market_data: MarketData) -> np.ndarray:
        """Extract numerical features from bond and market data"""
        
        # Time calculations
        time_to_maturity = (bond.maturity_date - datetime.now()).days / 365.25
        duration = self._calculate_duration(bond.coupon_rate, time_to_maturity)
        
        # Credit rating to numerical score
        credit_score = self._rating_to_score(bond.credit_rating)
        
        # Market data features
        treasury_yield = self._interpolate_treasury_yield(time_to_maturity, market_data.treasury_yield_curve)
        sector_spread = market_data.sector_spreads.get(bond.sector, 0.0)
        credit_spread = market_data.credit_spreads.get(bond.credit_rating, 0.0)
        
        # Liquidity score based on recent trading activity
        liquidity_score = self._calculate_liquidity_score(bond.cusip, market_data.recent_trades)
        
        features = np.array([
            bond.coupon_rate,
            time_to_maturity,
            duration,
            credit_score,
            sector_spread,
            treasury_yield,
            market_data.volatility_index,
            liquidity_score
        ])
        
        return features.reshape(1, -1)
    
    def _calculate_duration(self, coupon_rate: float, time_to_maturity: float) -> float:
        """Calculate modified duration approximation"""
        if coupon_rate == 0:
            return time_to_maturity
        
        # Simplified duration calculation
        duration = (1 - (1 + coupon_rate) ** (-time_to_maturity)) / coupon_rate
        return duration / (1 + coupon_rate)
    
    def _rating_to_score(self, rating: str) -> float:
        """Convert credit rating to numerical score"""
        rating_map = {
            'AAA': 1.0, 'AA+': 2.0, 'AA': 3.0, 'AA-': 4.0,
            'A+': 5.0, 'A': 6.0, 'A-': 7.0,
            'BBB+': 8.0, 'BBB': 9.0, 'BBB-': 10.0,
            'BB+': 11.0, 'BB': 12.0, 'BB-': 13.0,
            'B+': 14.0, 'B': 15.0, 'B-': 16.0,
            'CCC+': 17.0, 'CCC': 18.0, 'CCC-': 19.0,
            'CC': 20.0, 'C': 21.0, 'D': 22.0
        }
        return rating_map.get(rating, 10.0)  # Default to BBB-
    
    def _interpolate_treasury_yield(self, maturity: float, yield_curve: Dict[str, float]) -> float:
        """Interpolate treasury yield for given maturity"""
        # Convert tenor strings to years
        tenor_map = {'1M': 1/12, '3M': 0.25, '6M': 0.5, '1Y': 1, '2Y': 2, '5Y': 5, '10Y': 10, '30Y': 30}
        
        tenors = []
        yields = []
        for tenor, yield_val in yield_curve.items():
            if tenor in tenor_map:
                tenors.append(tenor_map[tenor])
                yields.append(yield_val)
        
        if not tenors:
            return 0.03  # Default 3% if no data
        
        # Simple linear interpolation
        tenors = np.array(tenors)
        yields = np.array(yields)
        
        if maturity <= min(tenors):
            return yields[np.argmin(tenors)]
        elif maturity >= max(tenors):
            return yields[np.argmax(tenors)]
        else:
            return np.interp(maturity, tenors, yields)
    
    def _calculate_liquidity_score(self, cusip: str, recent_trades: List[Dict]) -> float:
        """Calculate liquidity score based on recent trading activity"""
        bond_trades = [trade for trade in recent_trades if trade.get('cusip') == cusip]
        
        if not bond_trades:
            return 0.1  # Low liquidity if no recent trades
        
        # Score based on trade frequency and volume
        trade_count = len(bond_trades)
        total_volume = sum(trade.get('volume', 0) for trade in bond_trades)
        
        # Normalize to 0-1 scale
        liquidity_score = min(1.0, (trade_count * 0.1) + (total_volume / 1000000 * 0.1))
        return max(0.1, liquidity_score)
    
    def train(self, training_data: List[Dict]) -> Dict[str, float]:
        """Train the price discovery model"""
        logger.info("Training price discovery model...")
        
        # Prepare training data
        features = []
        targets = []
        
        for data_point in training_data:
            bond = BondFeatures(**data_point['bond'])
            market_data = MarketData(**data_point['market_data'])
            actual_price = data_point['actual_price']
            
            feature_vector = self._extract_features(bond, market_data)
            features.append(feature_vector.flatten())
            targets.append(actual_price)
        
        if len(features) < 10:
            logger.warning("Insufficient training data, using default model")
            self.model = RandomForestRegressor(n_estimators=10, random_state=42)
            self.is_trained = False
            return {'mae': 0.0, 'r2': 0.0}
        
        X = np.array(features)
        y = np.array(targets)
        
        # Split data
        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
        
        # Scale features
        X_train_scaled = self.scaler.fit_transform(X_train)
        X_test_scaled = self.scaler.transform(X_test)
        
        # Train ensemble model
        self.model = GradientBoostingRegressor(
            n_estimators=100,
            learning_rate=0.1,
            max_depth=6,
            random_state=42
        )
        
        self.model.fit(X_train_scaled, y_train)
        
        # Evaluate model
        y_pred = self.model.predict(X_test_scaled)
        mae = mean_absolute_error(y_test, y_pred)
        r2 = r2_score(y_test, y_pred)
        
        self.is_trained = True
        logger.info(f"Model trained - MAE: {mae:.4f}, R²: {r2:.4f}")
        
        return {'mae': mae, 'r2': r2}
    
    def predict_price(self, bond: BondFeatures, market_data: MarketData) -> PriceEstimate:
        """Predict fair value for a bond"""
        
        if not self.is_trained or self.model is None:
            # Fallback to heuristic pricing
            return self._heuristic_pricing(bond, market_data)
        
        try:
            # Extract features
            features = self._extract_features(bond, market_data)
            features_scaled = self.scaler.transform(features)
            
            # Make prediction
            predicted_price = self.model.predict(features_scaled)[0]
            
            # Calculate confidence based on feature importance and market conditions
            confidence = self._calculate_confidence(bond, market_data, features)
            
            # Generate reasoning
            reasoning = self._generate_reasoning(bond, market_data, predicted_price)
            
            # Calculate price range based on confidence
            price_std = predicted_price * (1 - confidence) * 0.1
            price_range = (
                max(0, predicted_price - 2 * price_std),
                predicted_price + 2 * price_std
            )
            
            # Feature importance for explanation
            factors = self._get_price_factors(bond, market_data)
            
            return PriceEstimate(
                fair_value=predicted_price,
                confidence=confidence,
                reasoning=reasoning,
                price_range=price_range,
                factors=factors
            )
            
        except Exception as e:
            logger.error(f"Price prediction failed: {e}")
            return self._heuristic_pricing(bond, market_data)
    
    def _heuristic_pricing(self, bond: BondFeatures, market_data: MarketData) -> PriceEstimate:
        """Fallback heuristic pricing when ML model is unavailable"""
        
        # Simple bond pricing formula
        time_to_maturity = (bond.maturity_date - datetime.now()).days / 365.25
        treasury_yield = self._interpolate_treasury_yield(time_to_maturity, market_data.treasury_yield_curve)
        credit_spread = market_data.credit_spreads.get(bond.credit_rating, 0.02)
        sector_spread = market_data.sector_spreads.get(bond.sector, 0.01)
        
        discount_rate = treasury_yield + credit_spread + sector_spread
        
        # Present value calculation
        pv = 0
        periods = int(time_to_maturity * self._get_payment_frequency(bond.payment_frequency))
        
        for period in range(1, periods + 1):
            coupon_payment = bond.face_value * bond.coupon_rate / self._get_payment_frequency(bond.payment_frequency)
            pv += coupon_payment / ((1 + discount_rate / self._get_payment_frequency(bond.payment_frequency)) ** period)
        
        # Add principal repayment
        pv += bond.face_value / ((1 + discount_rate) ** time_to_maturity)
        
        # Convert to percentage of par
        fair_value = (pv / bond.face_value) * 100
        
        return PriceEstimate(
            fair_value=fair_value,
            confidence=0.6,  # Lower confidence for heuristic
            reasoning="Heuristic pricing based on yield curve and credit spreads",
            price_range=(fair_value * 0.95, fair_value * 1.05),
            factors={
                'treasury_yield': treasury_yield,
                'credit_spread': credit_spread,
                'sector_spread': sector_spread,
                'time_to_maturity': time_to_maturity
            }
        )
    
    def _get_payment_frequency(self, frequency: str) -> int:
        """Get number of payments per year"""
        freq_map = {'ANNUAL': 1, 'SEMI_ANNUAL': 2, 'QUARTERLY': 4, 'MONTHLY': 12}
        return freq_map.get(frequency, 2)  # Default to semi-annual
    
    def _calculate_confidence(self, bond: BondFeatures, market_data: MarketData, features: np.ndarray) -> float:
        """Calculate prediction confidence"""
        base_confidence = 0.8
        
        # Reduce confidence for illiquid bonds
        liquidity_score = features[0, -1]  # Last feature is liquidity
        confidence = base_confidence * (0.5 + 0.5 * liquidity_score)
        
        # Reduce confidence for high volatility
        if market_data.volatility_index > 0.3:
            confidence *= 0.8
        
        # Reduce confidence for bonds close to maturity or very long-term
        time_to_maturity = features[0, 1]  # Second feature is time to maturity
        if time_to_maturity < 0.25 or time_to_maturity > 30:
            confidence *= 0.9
        
        return max(0.3, min(0.95, confidence))
    
    def _generate_reasoning(self, bond: BondFeatures, market_data: MarketData, predicted_price: float) -> str:
        """Generate human-readable reasoning for the price estimate"""
        
        reasons = []
        
        # Credit quality
        if bond.credit_rating in ['AAA', 'AA+', 'AA', 'AA-']:
            reasons.append("High credit quality supports premium pricing")
        elif bond.credit_rating in ['BBB+', 'BBB', 'BBB-']:
            reasons.append("Investment grade credit quality")
        else:
            reasons.append("Below investment grade increases risk premium")
        
        # Maturity
        time_to_maturity = (bond.maturity_date - datetime.now()).days / 365.25
        if time_to_maturity < 2:
            reasons.append("Short maturity reduces interest rate risk")
        elif time_to_maturity > 10:
            reasons.append("Long maturity increases duration risk")
        
        # Market conditions
        if market_data.volatility_index > 0.25:
            reasons.append("High market volatility increases uncertainty")
        
        # Coupon vs market rates
        treasury_yield = self._interpolate_treasury_yield(time_to_maturity, market_data.treasury_yield_curve)
        if bond.coupon_rate > treasury_yield + 0.02:
            reasons.append("Above-market coupon supports price premium")
        elif bond.coupon_rate < treasury_yield - 0.01:
            reasons.append("Below-market coupon pressures pricing")
        
        return "; ".join(reasons)
    
    def _get_price_factors(self, bond: BondFeatures, market_data: MarketData) -> Dict[str, float]:
        """Get key factors affecting the price"""
        
        time_to_maturity = (bond.maturity_date - datetime.now()).days / 365.25
        treasury_yield = self._interpolate_treasury_yield(time_to_maturity, market_data.treasury_yield_curve)
        
        return {
            'treasury_yield': treasury_yield,
            'credit_spread': market_data.credit_spreads.get(bond.credit_rating, 0.02),
            'sector_spread': market_data.sector_spreads.get(bond.sector, 0.01),
            'coupon_rate': bond.coupon_rate,
            'time_to_maturity': time_to_maturity,
            'volatility': market_data.volatility_index
        }
    
    def save_model(self, filepath: str):
        """Save trained model to disk"""
        if self.model is not None:
            model_data = {
                'model': self.model,
                'scaler': self.scaler,
                'is_trained': self.is_trained,
                'feature_columns': self.feature_columns
            }
            joblib.dump(model_data, filepath)
            logger.info(f"Model saved to {filepath}")
    
    def load_model(self, filepath: str):
        """Load trained model from disk"""
        try:
            model_data = joblib.load(filepath)
            self.model = model_data['model']
            self.scaler = model_data['scaler']
            self.is_trained = model_data['is_trained']
            self.feature_columns = model_data['feature_columns']
            logger.info(f"Model loaded from {filepath}")
        except Exception as e:
            logger.error(f"Failed to load model: {e}")
            self.is_trained = False