"""
BondFlow Pro AI Services
Main FastAPI application for AI-powered price discovery and matching
"""

from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Dict, List, Optional
import uvicorn
import os
from datetime import datetime
from dotenv import load_dotenv

from models.price_discovery import PriceDiscoveryModel, BondFeatures, MarketData, PriceEstimate
from models.order_matching import IntelligentOrderMatcher, Order, OrderType, UserProfile
from models.yield_curve import YieldCurveGenerator, YieldPoint

load_dotenv()

app = FastAPI(
    title="BondFlow Pro AI Services",
    description="AI-powered price discovery and order matching for corporate bonds",
    version="1.0.0"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Configure appropriately for production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize AI models
price_model = PriceDiscoveryModel()
order_matcher = IntelligentOrderMatcher()
yield_generator = YieldCurveGenerator()

# Pydantic models for API
class BondRequest(BaseModel):
    cusip: str
    face_value: float
    coupon_rate: float
    maturity_date: str
    issue_date: str
    credit_rating: str
    sector: str
    issuer_name: str
    payment_frequency: str

class MarketDataRequest(BaseModel):
    treasury_yield_curve: Dict[str, float]
    credit_spreads: Dict[str, float]
    sector_spreads: Dict[str, float]
    volatility_index: float
    recent_trades: List[Dict]

class OrderRequest(BaseModel):
    id: str
    user_id: str
    bond_id: str
    order_type: str
    quantity: float
    price: Optional[float]

class UserProfileRequest(BaseModel):
    user_id: str
    risk_tolerance: str
    preferred_sectors: List[str]
    average_trade_size: float
    trading_frequency: float
    historical_performance: float
    liquidity_preference: str

@app.get("/")
async def root():
    return {
        "message": "BondFlow Pro AI Services",
        "version": "1.0.0",
        "endpoints": {
            "price_discovery": "/api/v1/price-discovery",
            "order_matching": "/api/v1/order-matching",
            "yield_curve": "/api/v1/yield-curve",
            "risk_assessment": "/api/v1/risk-assessment"
        }
    }

@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "ai-services",
        "version": "1.0.0",
        "models": {
            "price_discovery": price_model.is_trained,
            "order_matcher": len(order_matcher.order_books),
            "yield_generator": len(yield_generator.historical_data)
        }
    }

@app.post("/api/v1/price-discovery")
async def price_discovery(bond: BondRequest, market_data: MarketDataRequest):
    """Get AI-powered price estimate for a bond"""
    try:
        # Convert request to domain objects
        bond_features = BondFeatures(
            cusip=bond.cusip,
            face_value=bond.face_value,
            coupon_rate=bond.coupon_rate,
            maturity_date=datetime.fromisoformat(bond.maturity_date),
            issue_date=datetime.fromisoformat(bond.issue_date),
            credit_rating=bond.credit_rating,
            sector=bond.sector,
            issuer_name=bond.issuer_name,
            payment_frequency=bond.payment_frequency
        )
        
        market_data_obj = MarketData(
            treasury_yield_curve=market_data.treasury_yield_curve,
            credit_spreads=market_data.credit_spreads,
            sector_spreads=market_data.sector_spreads,
            volatility_index=market_data.volatility_index,
            recent_trades=market_data.recent_trades
        )
        
        # Get price estimate
        estimate = price_model.predict_price(bond_features, market_data_obj)
        
        return {
            "fair_value": estimate.fair_value,
            "confidence": estimate.confidence,
            "reasoning": estimate.reasoning,
            "price_range": {
                "lower": estimate.price_range[0],
                "upper": estimate.price_range[1]
            },
            "factors": estimate.factors
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Price discovery failed: {str(e)}")

@app.post("/api/v1/order-matching")
async def submit_order(order: OrderRequest):
    """Submit order for intelligent matching"""
    try:
        # Convert to domain object
        order_obj = Order(
            id=order.id,
            user_id=order.user_id,
            bond_id=order.bond_id,
            order_type=OrderType(order.order_type),
            quantity=order.quantity,
            price=order.price,
            timestamp=datetime.now()
        )
        
        # Process order
        matches = order_matcher.add_order(order_obj)
        
        return {
            "order_id": order.id,
            "status": order_obj.status.value,
            "matches": [
                {
                    "buy_order_id": match.buy_order_id,
                    "sell_order_id": match.sell_order_id,
                    "quantity": match.quantity,
                    "price": match.price,
                    "match_quality": match.match_quality
                }
                for match in matches
            ],
            "remaining_quantity": order_obj.remaining_quantity
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Order matching failed: {str(e)}")

@app.get("/api/v1/order-book/{bond_id}")
async def get_order_book(bond_id: str):
    """Get order book for a bond"""
    try:
        order_book = order_matcher.get_order_book(bond_id)
        if not order_book:
            return {"bond_id": bond_id, "buy_orders": [], "sell_orders": []}
        
        return {
            "bond_id": bond_id,
            "buy_orders": [
                {
                    "id": order.id,
                    "user_id": order.user_id,
                    "quantity": order.remaining_quantity,
                    "price": order.price,
                    "timestamp": order.timestamp.isoformat()
                }
                for order in order_book.buy_orders[:10]  # Top 10
            ],
            "sell_orders": [
                {
                    "id": order.id,
                    "user_id": order.user_id,
                    "quantity": order.remaining_quantity,
                    "price": order.price,
                    "timestamp": order.timestamp.isoformat()
                }
                for order in order_book.sell_orders[:10]  # Top 10
            ]
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get order book: {str(e)}")

@app.get("/api/v1/market-depth/{bond_id}")
async def get_market_depth(bond_id: str, levels: int = 5):
    """Get market depth for a bond"""
    try:
        depth = order_matcher.get_market_depth(bond_id, levels)
        return depth
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get market depth: {str(e)}")

@app.post("/api/v1/user-profile")
async def update_user_profile(profile: UserProfileRequest):
    """Update user trading profile"""
    try:
        user_profile = UserProfile(
            user_id=profile.user_id,
            risk_tolerance=profile.risk_tolerance,
            preferred_sectors=profile.preferred_sectors,
            average_trade_size=profile.average_trade_size,
            trading_frequency=profile.trading_frequency,
            historical_performance=profile.historical_performance,
            liquidity_preference=profile.liquidity_preference
        )
        
        order_matcher.update_user_profile(user_profile)
        
        return {"status": "success", "user_id": profile.user_id}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update user profile: {str(e)}")

@app.get("/api/v1/yield-curve/{sector}/{credit_rating}")
async def get_yield_curve(sector: str, credit_rating: str):
    """Generate yield curve for sector and credit rating"""
    try:
        curve = yield_generator.generate_yield_curve(sector, credit_rating)
        
        return {
            "sector": curve.sector,
            "credit_rating": curve.credit_rating,
            "curve_points": [{"maturity": point[0], "yield": point[1]} for point in curve.curve_points],
            "confidence_bands": [
                {"maturity": band[0], "lower": band[1], "upper": band[2]} 
                for band in curve.confidence_bands
            ],
            "last_updated": curve.last_updated.isoformat(),
            "model_version": curve.model_version,
            "statistics": yield_generator.get_curve_statistics(curve)
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Yield curve generation failed: {str(e)}")

@app.post("/api/v1/yield-data")
async def add_yield_data(
    cusip: str,
    maturity: float,
    yield_rate: float,
    credit_rating: str,
    sector: str,
    liquidity_score: float
):
    """Add yield data point"""
    try:
        yield_point = YieldPoint(
            maturity=maturity,
            yield_rate=yield_rate,
            credit_rating=credit_rating,
            sector=sector,
            liquidity_score=liquidity_score,
            timestamp=datetime.now()
        )
        
        yield_generator.add_bond_data(yield_point)
        
        return {"status": "success", "cusip": cusip}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to add yield data: {str(e)}")

@app.post("/api/v1/treasury-curve")
async def update_treasury_curve(treasury_data: Dict[str, float]):
    """Update treasury yield curve"""
    try:
        yield_generator.update_treasury_curve(treasury_data)
        return {"status": "success", "points": len(treasury_data)}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to update treasury curve: {str(e)}")

@app.get("/api/v1/dark-pool/{bond_id}")
async def get_dark_pool_opportunities(bond_id: str):
    """Get dark pool trading opportunities"""
    try:
        opportunities = order_matcher.find_dark_pool_matches(bond_id)
        return {"bond_id": bond_id, "opportunities": opportunities}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to get dark pool opportunities: {str(e)}")

@app.post("/api/v1/risk-assessment")
async def risk_assessment(bond: BondRequest, market_data: MarketDataRequest):
    """Assess risk metrics for a bond"""
    try:
        # Simple risk assessment based on bond characteristics
        risk_factors = {}
        
        # Credit risk
        credit_scores = {
            'AAA': 1, 'AA+': 2, 'AA': 3, 'AA-': 4,
            'A+': 5, 'A': 6, 'A-': 7,
            'BBB+': 8, 'BBB': 9, 'BBB-': 10,
            'BB+': 11, 'BB': 12, 'BB-': 13,
            'B+': 14, 'B': 15, 'B-': 16
        }
        credit_risk = credit_scores.get(bond.credit_rating, 10) / 16.0
        
        # Duration risk
        maturity_date = datetime.fromisoformat(bond.maturity_date)
        time_to_maturity = (maturity_date - datetime.now()).days / 365.25
        duration_risk = min(1.0, time_to_maturity / 30.0)  # Normalize to 30 years
        
        # Liquidity risk (based on sector)
        sector_liquidity = {
            'TECHNOLOGY': 0.2, 'FINANCIALS': 0.3, 'HEALTHCARE': 0.25,
            'INDUSTRIALS': 0.4, 'ENERGY': 0.6, 'UTILITIES': 0.35
        }
        liquidity_risk = sector_liquidity.get(bond.sector, 0.5)
        
        # Market risk
        market_risk = market_data.volatility_index
        
        # Overall risk score
        overall_risk = (credit_risk * 0.3 + duration_risk * 0.25 + 
                       liquidity_risk * 0.25 + market_risk * 0.2)
        
        return {
            "overall_risk_score": overall_risk,
            "risk_factors": {
                "credit_risk": credit_risk,
                "duration_risk": duration_risk,
                "liquidity_risk": liquidity_risk,
                "market_risk": market_risk
            },
            "risk_level": "LOW" if overall_risk < 0.3 else "MEDIUM" if overall_risk < 0.7 else "HIGH",
            "recommendations": [
                "Monitor credit rating changes" if credit_risk > 0.5 else None,
                "Consider duration hedging" if duration_risk > 0.5 else None,
                "Assess liquidity needs" if liquidity_risk > 0.5 else None,
                "Monitor market volatility" if market_risk > 0.3 else None
            ]
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Risk assessment failed: {str(e)}")

if __name__ == "__main__":
    port = int(os.getenv("AI_SERVICE_PORT", "8000"))
    uvicorn.run(app, host="0.0.0.0", port=port)