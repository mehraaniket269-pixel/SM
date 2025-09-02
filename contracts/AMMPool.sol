// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/security/Pausable.sol";

/**
 * @title AMMPool
 * @dev Automated Market Maker pool for illiquid bond trading
 * Implements constant product formula with dynamic fee adjustment
 */
contract AMMPool is ERC20, ReentrancyGuard, Ownable, Pausable {
    IERC20 public immutable bondToken;
    IERC20 public immutable stablecoin;
    
    uint256 public bondReserve;
    uint256 public stablecoinReserve;
    uint256 public feeRate = 30; // 0.3% in basis points
    uint256 public constant MAX_FEE_RATE = 1000; // 10% max fee
    uint256 public constant FEE_DENOMINATOR = 10000;
    
    // Risk management
    uint256 public impermanentLossThreshold = 500; // 5% in basis points
    bool public emergencyPaused = false;
    
    // LP tracking
    mapping(address => uint256) public lpTokenBalance;
    mapping(address => uint256) public feesEarned;
    
    event LiquidityAdded(address indexed provider, uint256 bondAmount, uint256 stablecoinAmount, uint256 lpTokens);
    event LiquidityRemoved(address indexed provider, uint256 bondAmount, uint256 stablecoinAmount, uint256 lpTokens);
    event Swap(address indexed trader, address tokenIn, address tokenOut, uint256 amountIn, uint256 amountOut);
    event FeeRateUpdated(uint256 oldRate, uint256 newRate);
    event EmergencyPause(bool paused);
    
    constructor(
        address _bondToken,
        address _stablecoin,
        string memory _name,
        string memory _symbol
    ) ERC20(_name, _symbol) {
        require(_bondToken != address(0), "Invalid bond token");
        require(_stablecoin != address(0), "Invalid stablecoin");
        
        bondToken = IERC20(_bondToken);
        stablecoin = IERC20(_stablecoin);
    }
    
    /**
     * @dev Add liquidity to the pool
     * @param bondAmount Amount of bond tokens to add
     * @param stablecoinAmount Amount of stablecoins to add
     * @return lpTokens Amount of LP tokens minted
     */
    function addLiquidity(
        uint256 bondAmount,
        uint256 stablecoinAmount
    ) external nonReentrant whenNotPaused returns (uint256 lpTokens) {
        require(bondAmount > 0 && stablecoinAmount > 0, "Invalid amounts");
        
        if (totalSupply() == 0) {
            // Initial liquidity
            lpTokens = sqrt(bondAmount * stablecoinAmount);
            require(lpTokens > 0, "Insufficient initial liquidity");
        } else {
            // Subsequent liquidity - maintain ratio
            uint256 bondLpTokens = (bondAmount * totalSupply()) / bondReserve;
            uint256 stablecoinLpTokens = (stablecoinAmount * totalSupply()) / stablecoinReserve;
            lpTokens = bondLpTokens < stablecoinLpTokens ? bondLpTokens : stablecoinLpTokens;
            
            require(lpTokens > 0, "Insufficient liquidity amount");
        }
        
        // Transfer tokens
        bondToken.transferFrom(msg.sender, address(this), bondAmount);
        stablecoin.transferFrom(msg.sender, address(this), stablecoinAmount);
        
        // Update reserves
        bondReserve += bondAmount;
        stablecoinReserve += stablecoinAmount;
        
        // Mint LP tokens
        _mint(msg.sender, lpTokens);
        lpTokenBalance[msg.sender] += lpTokens;
        
        emit LiquidityAdded(msg.sender, bondAmount, stablecoinAmount, lpTokens);
    }
    
    /**
     * @dev Remove liquidity from the pool
     * @param lpTokens Amount of LP tokens to burn
     * @return bondAmount Amount of bond tokens returned
     * @return stablecoinAmount Amount of stablecoins returned
     */
    function removeLiquidity(
        uint256 lpTokens
    ) external nonReentrant returns (uint256 bondAmount, uint256 stablecoinAmount) {
        require(lpTokens > 0, "Invalid LP token amount");
        require(balanceOf(msg.sender) >= lpTokens, "Insufficient LP tokens");
        
        uint256 totalLpSupply = totalSupply();
        bondAmount = (lpTokens * bondReserve) / totalLpSupply;
        stablecoinAmount = (lpTokens * stablecoinReserve) / totalLpSupply;
        
        require(bondAmount > 0 && stablecoinAmount > 0, "Insufficient liquidity");
        
        // Update reserves
        bondReserve -= bondAmount;
        stablecoinReserve -= stablecoinAmount;
        
        // Burn LP tokens
        _burn(msg.sender, lpTokens);
        lpTokenBalance[msg.sender] -= lpTokens;
        
        // Transfer tokens back
        bondToken.transfer(msg.sender, bondAmount);
        stablecoin.transfer(msg.sender, stablecoinAmount);
        
        emit LiquidityRemoved(msg.sender, bondAmount, stablecoinAmount, lpTokens);
    }
    
    /**
     * @dev Swap bond tokens for stablecoins
     * @param bondAmount Amount of bond tokens to swap
     * @return stablecoinOut Amount of stablecoins received
     */
    function swapBondForStablecoin(
        uint256 bondAmount
    ) external nonReentrant whenNotPaused returns (uint256 stablecoinOut) {
        require(bondAmount > 0, "Invalid bond amount");
        require(!emergencyPaused, "Emergency pause active");
        
        stablecoinOut = getAmountOut(bondAmount, bondReserve, stablecoinReserve);
        require(stablecoinOut > 0, "Insufficient output amount");
        require(stablecoinOut < stablecoinReserve, "Insufficient liquidity");
        
        // Transfer bond tokens in
        bondToken.transferFrom(msg.sender, address(this), bondAmount);
        
        // Update reserves
        bondReserve += bondAmount;
        stablecoinReserve -= stablecoinOut;
        
        // Transfer stablecoins out
        stablecoin.transfer(msg.sender, stablecoinOut);
        
        emit Swap(msg.sender, address(bondToken), address(stablecoin), bondAmount, stablecoinOut);
    }
    
    /**
     * @dev Swap stablecoins for bond tokens
     * @param stablecoinAmount Amount of stablecoins to swap
     * @return bondOut Amount of bond tokens received
     */
    function swapStablecoinForBond(
        uint256 stablecoinAmount
    ) external nonReentrant whenNotPaused returns (uint256 bondOut) {
        require(stablecoinAmount > 0, "Invalid stablecoin amount");
        require(!emergencyPaused, "Emergency pause active");
        
        bondOut = getAmountOut(stablecoinAmount, stablecoinReserve, bondReserve);
        require(bondOut > 0, "Insufficient output amount");
        require(bondOut < bondReserve, "Insufficient liquidity");
        
        // Transfer stablecoins in
        stablecoin.transferFrom(msg.sender, address(this), stablecoinAmount);
        
        // Update reserves
        stablecoinReserve += stablecoinAmount;
        bondReserve -= bondOut;
        
        // Transfer bond tokens out
        bondToken.transfer(msg.sender, bondOut);
        
        emit Swap(msg.sender, address(stablecoin), address(bondToken), stablecoinAmount, bondOut);
    }
    
    /**
     * @dev Get current bond price in stablecoins
     * @return price Current price of bond token
     */
    function getPrice() external view returns (uint256 price) {
        if (bondReserve == 0) return 0;
        price = (stablecoinReserve * 1e18) / bondReserve;
    }
    
    /**
     * @dev Calculate output amount for a given input (with fees)
     * @param amountIn Input amount
     * @param reserveIn Input token reserve
     * @param reserveOut Output token reserve
     * @return amountOut Output amount after fees
     */
    function getAmountOut(
        uint256 amountIn,
        uint256 reserveIn,
        uint256 reserveOut
    ) public view returns (uint256 amountOut) {
        require(amountIn > 0, "Invalid input amount");
        require(reserveIn > 0 && reserveOut > 0, "Insufficient liquidity");
        
        uint256 amountInWithFee = amountIn * (FEE_DENOMINATOR - feeRate);
        uint256 numerator = amountInWithFee * reserveOut;
        uint256 denominator = (reserveIn * FEE_DENOMINATOR) + amountInWithFee;
        amountOut = numerator / denominator;
    }
    
    /**
     * @dev Calculate impermanent loss for LP providers
     * @return impermanentLoss Current impermanent loss percentage (basis points)
     */
    function calculateImpermanentLoss() external view returns (uint256 impermanentLoss) {
        if (bondReserve == 0 || stablecoinReserve == 0) return 0;
        
        // Simplified impermanent loss calculation
        // In production, this would use more sophisticated pricing models
        uint256 currentRatio = (bondReserve * 1e18) / stablecoinReserve;
        uint256 initialRatio = 1e18; // Assume 1:1 initial ratio for simplicity
        
        if (currentRatio > initialRatio) {
            impermanentLoss = ((currentRatio - initialRatio) * 10000) / initialRatio;
        } else {
            impermanentLoss = ((initialRatio - currentRatio) * 10000) / initialRatio;
        }
    }
    
    /**
     * @dev Update fee rate (only owner)
     * @param newFeeRate New fee rate in basis points
     */
    function updateFeeRate(uint256 newFeeRate) external onlyOwner {
        require(newFeeRate <= MAX_FEE_RATE, "Fee rate too high");
        uint256 oldRate = feeRate;
        feeRate = newFeeRate;
        emit FeeRateUpdated(oldRate, newFeeRate);
    }
    
    /**
     * @dev Emergency pause trading (only owner)
     * @param paused Whether to pause or unpause
     */
    function setEmergencyPause(bool paused) external onlyOwner {
        emergencyPaused = paused;
        emit EmergencyPause(paused);
    }
    
    /**
     * @dev Pause/unpause contract (only owner)
     */
    function pause() external onlyOwner {
        _pause();
    }
    
    function unpause() external onlyOwner {
        _unpause();
    }
    
    /**
     * @dev Square root function for initial liquidity calculation
     */
    function sqrt(uint256 x) internal pure returns (uint256) {
        if (x == 0) return 0;
        uint256 z = (x + 1) / 2;
        uint256 y = x;
        while (z < y) {
            y = z;
            z = (x / z + z) / 2;
        }
        return y;
    }
    
    /**
     * @dev Get pool information
     */
    function getPoolInfo() external view returns (
        uint256 _bondReserve,
        uint256 _stablecoinReserve,
        uint256 _totalLPTokens,
        uint256 _feeRate,
        uint256 _impermanentLoss
    ) {
        _bondReserve = bondReserve;
        _stablecoinReserve = stablecoinReserve;
        _totalLPTokens = totalSupply();
        _feeRate = feeRate;
        _impermanentLoss = this.calculateImpermanentLoss();
    }
}