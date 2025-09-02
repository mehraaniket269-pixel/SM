"""
Yield Curve Generation
AI-powered yield curve construction for corporate bonds
"""

import numpy as np
import pandas as pd
from typing import Dict, List, Optional, Tuple
from dataclasses import dataclass
from datetime import datetime, timedelta
from scipy.interpolate import CubicSpline, interp1d
from scipy.optimize import minimize
import logging

logger = logging.getLogger(__name__)

@dataclass
class YieldPoint:
    """Single point on yield curve"""
    maturity: float  # Years
    yield_rate: float  # Decimal (e.g., 0.05 for 5%)
    credit_rating: str
    sector: str
    liquidity_score: float
    timestamp: datetime

@dataclass
class YieldCurve:
    """Complete yield curve"""
    sector: str
    credit_rating: str
    curve_points: List[Tuple[float, float]]  # (maturity, yield)
    confidence_bands: List[Tuple[float, float, float]]  # (maturity, lower, upper)
    last_updated: datetime
    model_version: str

class YieldCurveGenerator:
    """AI-powered yield curve generation"""
    
    def __init__(self):
        self.treasury_curve = None
        self.credit_spreads = {}
        self.sector_spreads = {}
        self.historical_data = []
        
    def update_treasury_curve(self, treasury_data: Dict[str, float]):
        """Update base treasury yield curve"""
        
        # Convert tenor strings to years
        tenor_map = {
            '1M': 1/12, '3M': 0.25, '6M': 0.5, '1Y': 1, '2Y': 2, 
            '3Y': 3, '5Y': 5, '7Y': 7, '10Y': 10, '20Y': 20, '30Y': 30
        }
        
        maturities = []
        yields = []
        
        for tenor, yield_rate in treasury_data.items():
            if tenor in tenor_map:
                maturities.append(tenor_map[tenor])
                yields.append(yield_rate)
        
        if len(maturities) >= 3:
            # Sort by maturity
            sorted_data = sorted(zip(maturities, yields))
            maturities, yields = zip(*sorted_data)
            
            # Create interpolation function
            self.treasury_curve = CubicSpline(maturities, yields, extrapolate=True)
            logger.info(f"Updated treasury curve with {len(maturities)} points")
        else:
            logger.warning("Insufficient treasury data for curve construction")
    
    def add_bond_data(self, yield_point: YieldPoint):
        """Add bond yield data point"""
        self.historical_data.append(yield_point)
        
        # Keep only recent data (last 30 days)
        cutoff_date = datetime.now() - timedelta(days=30)
        self.historical_data = [
            point for point in self.historical_data 
            if point.timestamp > cutoff_date
        ]
    
    def generate_yield_curve(
        self, 
        sector: str, 
        credit_rating: str,
        target_maturities: Optional[List[float]] = None
    ) -> YieldCurve:
        """Generate yield curve for specific sector and credit rating"""
        
        if target_maturities is None:
            target_maturities = [0.25, 0.5, 1, 2, 3, 5, 7, 10, 15, 20, 30]
        
        # Filter relevant data points
        relevant_points = [
            point for point in self.historical_data
            if point.sector == sector and point.credit_rating == credit_rating
        ]
        
        if len(relevant_points) < 3:
            # Fallback to model-based curve
            return self._generate_model_based_curve(sector, credit_rating, target_maturities)
        
        # Extract data for curve fitting
        maturities = [point.maturity for point in relevant_points]
        yields = [point.yield_rate for point in relevant_points]
        liquidity_scores = [point.liquidity_score for point in relevant_points]
        
        # Weight points by liquidity and recency
        weights = self._calculate_weights(relevant_points)
        
        # Fit curve with weighted data
        curve_points = self._fit_weighted_curve(
            maturities, yields, weights, target_maturities
        )
        
        # Calculate confidence bands
        confidence_bands = self._calculate_confidence_bands(
            relevant_points, curve_points, target_maturities
        )
        
        return YieldCurve(
            sector=sector,
            credit_rating=credit_rating,
            curve_points=curve_points,
            confidence_bands=confidence_bands,
            last_updated=datetime.now(),
            model_version="1.0"
        )
    
    def _generate_model_based_curve(
        self, 
        sector: str, 
        credit_rating: str, 
        target_maturities: List[float]
    ) -> YieldCurve:
        """Generate curve using model when insufficient data"""
        
        if self.treasury_curve is None:
            # Use default flat curve if no treasury data
            base_yield = 0.03  # 3% default
            curve_points = [(maturity, base_yield) for maturity in target_maturities]
        else:
            # Start with treasury curve
            treasury_yields = [self.treasury_curve(maturity) for maturity in target_maturities]
            
            # Add credit spread
            credit_spread = self._estimate_credit_spread(credit_rating)
            
            # Add sector spread
            sector_spread = self._estimate_sector_spread(sector)
            
            # Add term structure adjustments
            term_adjustments = self._calculate_term_adjustments(target_maturities, credit_rating)
            
            # Combine components
            curve_points = []
            for i, maturity in enumerate(target_maturities):
                total_yield = (
                    treasury_yields[i] + 
                    credit_spread + 
                    sector_spread + 
                    term_adjustments[i]
                )
                curve_points.append((maturity, max(0.001, total_yield)))  # Minimum 0.1%
        
        # Generate wide confidence bands for model-based curves
        confidence_bands = []
        for maturity, yield_rate in curve_points:
            uncertainty = 0.005 + 0.001 * maturity  # Increasing uncertainty with maturity
            confidence_bands.append((
                maturity,
                max(0.001, yield_rate - uncertainty),
                yield_rate + uncertainty
            ))
        
        return YieldCurve(
            sector=sector,
            credit_rating=credit_rating,
            curve_points=curve_points,
            confidence_bands=confidence_bands,
            last_updated=datetime.now(),
            model_version="1.0-model"
        )
    
    def _calculate_weights(self, yield_points: List[YieldPoint]) -> List[float]:
        """Calculate weights for yield points based on liquidity and recency"""
        
        weights = []
        current_time = datetime.now()
        
        for point in yield_points:
            # Recency weight (decay over 30 days)
            days_old = (current_time - point.timestamp).days
            recency_weight = np.exp(-days_old / 10.0)  # Exponential decay
            
            # Liquidity weight
            liquidity_weight = point.liquidity_score
            
            # Combined weight
            total_weight = recency_weight * liquidity_weight
            weights.append(max(0.1, total_weight))  # Minimum weight
        
        return weights
    
    def _fit_weighted_curve(
        self, 
        maturities: List[float], 
        yields: List[float], 
        weights: List[float],
        target_maturities: List[float]
    ) -> List[Tuple[float, float]]:
        """Fit weighted curve to data points"""
        
        # Convert to numpy arrays
        x = np.array(maturities)
        y = np.array(yields)
        w = np.array(weights)
        
        # Sort by maturity
        sorted_indices = np.argsort(x)
        x = x[sorted_indices]
        y = y[sorted_indices]
        w = w[sorted_indices]
        
        try:
            # Use weighted cubic spline if enough points
            if len(x) >= 4:
                # Create weighted interpolation
                # Duplicate points based on weights for pseudo-weighting
                weighted_x = []
                weighted_y = []
                
                for i in range(len(x)):
                    weight_factor = max(1, int(w[i] * 10))
                    weighted_x.extend([x[i]] * weight_factor)
                    weighted_y.extend([y[i]] * weight_factor)
                
                spline = CubicSpline(weighted_x, weighted_y, extrapolate=True)
                
            else:
                # Linear interpolation for few points
                spline = interp1d(x, y, kind='linear', fill_value='extrapolate')
            
            # Generate curve points
            curve_points = []
            for maturity in target_maturities:
                yield_rate = float(spline(maturity))
                curve_points.append((maturity, max(0.001, yield_rate)))
            
            return curve_points
            
        except Exception as e:
            logger.error(f"Curve fitting failed: {e}")
            # Fallback to simple linear interpolation
            interp_func = interp1d(x, y, kind='linear', fill_value='extrapolate')
            return [(maturity, float(interp_func(maturity))) for maturity in target_maturities]
    
    def _calculate_confidence_bands(
        self, 
        yield_points: List[YieldPoint],
        curve_points: List[Tuple[float, float]],
        target_maturities: List[float]
    ) -> List[Tuple[float, float, float]]:
        """Calculate confidence bands around yield curve"""
        
        confidence_bands = []
        
        for maturity, fitted_yield in curve_points:
            # Find nearby points for error estimation
            nearby_points = [
                point for point in yield_points
                if abs(point.maturity - maturity) <= 2.0  # Within 2 years
            ]
            
            if len(nearby_points) >= 2:
                # Calculate standard deviation of nearby points
                nearby_yields = [point.yield_rate for point in nearby_points]
                std_dev = np.std(nearby_yields)
                
                # Adjust for distance from data points
                min_distance = min(abs(point.maturity - maturity) for point in nearby_points)
                distance_factor = 1 + min_distance * 0.1
                
                uncertainty = std_dev * distance_factor
            else:
                # Default uncertainty based on maturity
                uncertainty = 0.002 + 0.001 * maturity  # 20bps + 10bps per year
            
            # 95% confidence interval (approximately 2 standard deviations)
            lower_bound = max(0.001, fitted_yield - 2 * uncertainty)
            upper_bound = fitted_yield + 2 * uncertainty
            
            confidence_bands.append((maturity, lower_bound, upper_bound))
        
        return confidence_bands
    
    def _estimate_credit_spread(self, credit_rating: str) -> float:
        """Estimate credit spread based on rating"""
        
        # Default credit spreads (in decimal form)
        default_spreads = {
            'AAA': 0.0005, 'AA+': 0.0008, 'AA': 0.0010, 'AA-': 0.0015,
            'A+': 0.0020, 'A': 0.0025, 'A-': 0.0035,
            'BBB+': 0.0050, 'BBB': 0.0075, 'BBB-': 0.0100,
            'BB+': 0.0150, 'BB': 0.0200, 'BB-': 0.0250,
            'B+': 0.0350, 'B': 0.0450, 'B-': 0.0550,
            'CCC+': 0.0750, 'CCC': 0.1000, 'CCC-': 0.1250,
            'CC': 0.1500, 'C': 0.2000, 'D': 0.2500
        }
        
        return default_spreads.get(credit_rating, 0.0100)  # Default to BBB-
    
    def _estimate_sector_spread(self, sector: str) -> float:
        """Estimate sector spread"""
        
        # Default sector spreads
        default_spreads = {
            'TECHNOLOGY': 0.0010,
            'HEALTHCARE': 0.0015,
            'FINANCIALS': 0.0020,
            'INDUSTRIALS': 0.0025,
            'CONSUMER_DISCRETIONARY': 0.0030,
            'CONSUMER_STAPLES': 0.0020,
            'ENERGY': 0.0040,
            'UTILITIES': 0.0015,
            'REAL_ESTATE': 0.0035,
            'MATERIALS': 0.0030,
            'TELECOMMUNICATIONS': 0.0025
        }
        
        return default_spreads.get(sector, 0.0025)  # Default spread
    
    def _calculate_term_adjustments(self, maturities: List[float], credit_rating: str) -> List[float]:
        """Calculate term structure adjustments"""
        
        adjustments = []
        
        # Credit quality affects term structure
        if credit_rating in ['AAA', 'AA+', 'AA', 'AA-']:
            # High quality: slight upward slope
            for maturity in maturities:
                adjustment = 0.0001 * np.log(1 + maturity)
                adjustments.append(adjustment)
        elif credit_rating in ['BBB+', 'BBB', 'BBB-']:
            # Investment grade: moderate slope
            for maturity in maturities:
                adjustment = 0.0002 * np.log(1 + maturity)
                adjustments.append(adjustment)
        else:
            # Below investment grade: steeper slope
            for maturity in maturities:
                adjustment = 0.0005 * np.log(1 + maturity)
                adjustments.append(adjustment)
        
        return adjustments
    
    def interpolate_yield(self, yield_curve: YieldCurve, maturity: float) -> float:
        """Interpolate yield for specific maturity"""
        
        if not yield_curve.curve_points:
            return 0.03  # Default 3%
        
        maturities = [point[0] for point in yield_curve.curve_points]
        yields = [point[1] for point in yield_curve.curve_points]
        
        if maturity <= min(maturities):
            return yields[0]
        elif maturity >= max(maturities):
            return yields[-1]
        else:
            # Linear interpolation
            return np.interp(maturity, maturities, yields)
    
    def get_curve_statistics(self, yield_curve: YieldCurve) -> Dict:
        """Get statistical summary of yield curve"""
        
        if not yield_curve.curve_points:
            return {}
        
        yields = [point[1] for point in yield_curve.curve_points]
        maturities = [point[0] for point in yield_curve.curve_points]
        
        # Calculate slope (10Y - 2Y)
        yield_2y = self.interpolate_yield(yield_curve, 2.0)
        yield_10y = self.interpolate_yield(yield_curve, 10.0)
        slope = yield_10y - yield_2y
        
        # Calculate curvature (2*5Y - 2Y - 10Y)
        yield_5y = self.interpolate_yield(yield_curve, 5.0)
        curvature = 2 * yield_5y - yield_2y - yield_10y
        
        return {
            'min_yield': min(yields),
            'max_yield': max(yields),
            'avg_yield': np.mean(yields),
            'slope_2y_10y': slope,
            'curvature': curvature,
            'short_rate': yields[0] if yields else 0,
            'long_rate': yields[-1] if yields else 0,
            'maturity_range': (min(maturities), max(maturities)) if maturities else (0, 0)
        }
    
    def compare_curves(self, curve1: YieldCurve, curve2: YieldCurve) -> Dict:
        """Compare two yield curves"""
        
        common_maturities = [0.25, 0.5, 1, 2, 3, 5, 7, 10, 15, 20, 30]
        
        differences = []
        for maturity in common_maturities:
            yield1 = self.interpolate_yield(curve1, maturity)
            yield2 = self.interpolate_yield(curve2, maturity)
            differences.append(yield1 - yield2)
        
        return {
            'avg_difference': np.mean(differences),
            'max_difference': max(differences),
            'min_difference': min(differences),
            'std_difference': np.std(differences),
            'differences_by_maturity': list(zip(common_maturities, differences))
        }