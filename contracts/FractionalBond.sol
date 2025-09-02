// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "./BondNFT.sol";

/**
 * @title FractionalBond
 * @dev ERC-20 contract for fractional ownership of corporate bonds
 * Each token represents a fraction of the underlying bond NFT
 */
contract FractionalBond is ERC20, AccessControl, Pausable, ReentrancyGuard {
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");
    bytes32 public constant MINTER_ROLE = keccak256("MINTER_ROLE");

    // Reference to the underlying bond NFT contract
    BondNFT public immutable bondNFTContract;
    
    // The token ID of the underlying bond NFT
    uint256 public immutable underlyingBondId;
    
    // Total number of fractions this bond is divided into
    uint256 public immutable totalFractions;
    
    // Value of each fraction in wei (face value / total fractions)
    uint256 public immutable fractionValue;
    
    // Coupon distribution tracking
    mapping(address => uint256) private _lastCouponClaim;
    uint256 private _totalCouponsDistributed;
    uint256 private _couponDistributionCount;
    
    // Redemption tracking
    bool private _isRedeemed;
    uint256 private _redemptionAmount;

    event CouponDistributed(uint256 totalAmount, uint256 perTokenAmount, uint256 distributionId);
    event CouponClaimed(address indexed holder, uint256 amount, uint256 distributionId);
    event BondRedeemed(uint256 totalAmount, uint256 perTokenAmount);
    event RedemptionClaimed(address indexed holder, uint256 amount);

    modifier onlyValidBond() {
        BondNFT.BondDetails memory bondDetails = bondNFTContract.getBondDetails(underlyingBondId);
        require(bondDetails.isActive, "Underlying bond is not active");
        _;
    }

    constructor(
        string memory name,
        string memory symbol,
        address bondNFTAddress,
        uint256 bondTokenId,
        uint256 _totalFractions
    ) ERC20(name, symbol) {
        require(bondNFTAddress != address(0), "Invalid bond NFT address");
        require(_totalFractions > 0, "Total fractions must be greater than 0");

        bondNFTContract = BondNFT(bondNFTAddress);
        underlyingBondId = bondTokenId;
        totalFractions = _totalFractions;

        // Verify the bond exists and get its details
        BondNFT.BondDetails memory bondDetails = bondNFTContract.getBondDetails(bondTokenId);
        require(bondDetails.faceValue > 0, "Invalid bond");

        fractionValue = bondDetails.faceValue / _totalFractions;
        require(fractionValue > 0, "Fraction value too small");

        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ADMIN_ROLE, msg.sender);
        _grantRole(MINTER_ROLE, msg.sender);
    }

    /**
     * @dev Mint fractional tokens to an address
     * @param to The address to mint tokens to
     * @param amount The amount of tokens to mint
     */
    function mint(address to, uint256 amount) external onlyRole(MINTER_ROLE) onlyValidBond {
        require(to != address(0), "Cannot mint to zero address");
        require(amount > 0, "Amount must be greater than 0");
        require(totalSupply() + amount <= totalFractions, "Cannot exceed total fractions");

        _mint(to, amount);
    }

    /**
     * @dev Burn fractional tokens from an address
     * @param from The address to burn tokens from
     * @param amount The amount of tokens to burn
     */
    function burn(address from, uint256 amount) external onlyRole(ADMIN_ROLE) {
        require(from != address(0), "Cannot burn from zero address");
        require(amount > 0, "Amount must be greater than 0");
        require(balanceOf(from) >= amount, "Insufficient balance");

        _burn(from, amount);
    }

    /**
     * @dev Distribute coupon payments to all token holders
     * @param totalCouponAmount The total coupon amount to distribute
     */
    function distributeCoupon(uint256 totalCouponAmount) 
        external 
        payable 
        onlyRole(ADMIN_ROLE) 
        onlyValidBond 
        nonReentrant 
    {
        require(msg.value == totalCouponAmount, "Sent value must match coupon amount");
        require(totalCouponAmount > 0, "Coupon amount must be greater than 0");
        require(totalSupply() > 0, "No tokens in circulation");

        _couponDistributionCount++;
        _totalCouponsDistributed += totalCouponAmount;

        uint256 perTokenAmount = totalCouponAmount / totalSupply();
        require(perTokenAmount > 0, "Per token amount too small");

        emit CouponDistributed(totalCouponAmount, perTokenAmount, _couponDistributionCount);
    }

    /**
     * @dev Claim coupon payments for a token holder
     * @param holder The address of the token holder
     */
    function claimCoupon(address holder) external nonReentrant {
        require(holder != address(0), "Invalid holder address");
        require(balanceOf(holder) > 0, "No tokens to claim for");
        require(_lastCouponClaim[holder] < _couponDistributionCount, "No new coupons to claim");

        uint256 holderBalance = balanceOf(holder);
        uint256 unclaimedDistributions = _couponDistributionCount - _lastCouponClaim[holder];
        
        // Calculate total claimable amount
        uint256 totalClaimable = 0;
        for (uint256 i = 0; i < unclaimedDistributions; i++) {
            // Simplified calculation - in production, would track per-distribution amounts
            totalClaimable += (holderBalance * _totalCouponsDistributed) / (totalSupply() * _couponDistributionCount);
        }

        require(totalClaimable > 0, "No coupon amount to claim");
        require(address(this).balance >= totalClaimable, "Insufficient contract balance");

        _lastCouponClaim[holder] = _couponDistributionCount;

        (bool success, ) = payable(holder).call{value: totalClaimable}("");
        require(success, "Coupon payment failed");

        emit CouponClaimed(holder, totalClaimable, _couponDistributionCount);
    }

    /**
     * @dev Redeem the bond at maturity
     * @param totalRedemptionAmount The total redemption amount (face value)
     */
    function redeemBond(uint256 totalRedemptionAmount) 
        external 
        payable 
        onlyRole(ADMIN_ROLE) 
        nonReentrant 
    {
        require(!_isRedeemed, "Bond already redeemed");
        require(msg.value == totalRedemptionAmount, "Sent value must match redemption amount");
        require(totalRedemptionAmount > 0, "Redemption amount must be greater than 0");
        require(totalSupply() > 0, "No tokens in circulation");

        // Check if bond has matured
        require(bondNFTContract.isBondMatured(underlyingBondId), "Bond has not matured yet");

        _isRedeemed = true;
        _redemptionAmount = totalRedemptionAmount;

        uint256 perTokenAmount = totalRedemptionAmount / totalSupply();
        emit BondRedeemed(totalRedemptionAmount, perTokenAmount);
    }

    /**
     * @dev Claim redemption amount for a token holder
     * @param holder The address of the token holder
     */
    function claimRedemption(address holder) external nonReentrant {
        require(_isRedeemed, "Bond not yet redeemed");
        require(holder != address(0), "Invalid holder address");
        
        uint256 holderBalance = balanceOf(holder);
        require(holderBalance > 0, "No tokens to redeem");

        uint256 redemptionShare = (holderBalance * _redemptionAmount) / totalSupply();
        require(redemptionShare > 0, "No redemption amount to claim");
        require(address(this).balance >= redemptionShare, "Insufficient contract balance");

        // Burn the tokens as they are being redeemed
        _burn(holder, holderBalance);

        (bool success, ) = payable(holder).call{value: redemptionShare}("");
        require(success, "Redemption payment failed");

        emit RedemptionClaimed(holder, redemptionShare);
    }

    /**
     * @dev Get the underlying bond details
     * @return The bond details from the NFT contract
     */
    function getUnderlyingBondDetails() external view returns (BondNFT.BondDetails memory) {
        return bondNFTContract.getBondDetails(underlyingBondId);
    }

    /**
     * @dev Get coupon information for a holder
     * @param holder The address to check
     * @return lastClaim The last coupon distribution claimed
     * @return availableClaims The number of unclaimed distributions
     */
    function getCouponInfo(address holder) external view returns (uint256 lastClaim, uint256 availableClaims) {
        lastClaim = _lastCouponClaim[holder];
        availableClaims = _couponDistributionCount > lastClaim ? _couponDistributionCount - lastClaim : 0;
    }

    /**
     * @dev Get redemption status
     * @return isRedeemed Whether the bond has been redeemed
     * @return redemptionAmount The total redemption amount
     */
    function getRedemptionInfo() external view returns (bool isRedeemed, uint256 redemptionAmount) {
        return (_isRedeemed, _redemptionAmount);
    }

    /**
     * @dev Get the total value represented by this fractional bond
     * @return The face value of the underlying bond
     */
    function getTotalValue() external view returns (uint256) {
        BondNFT.BondDetails memory bondDetails = bondNFTContract.getBondDetails(underlyingBondId);
        return bondDetails.faceValue;
    }

    /**
     * @dev Calculate the value of a specific amount of tokens
     * @param tokenAmount The amount of tokens
     * @return The value in wei
     */
    function calculateTokenValue(uint256 tokenAmount) external view returns (uint256) {
        return tokenAmount * fractionValue;
    }

    /**
     * @dev Get distribution statistics
     * @return totalDistributed Total coupons distributed
     * @return distributionCount Number of distributions
     */
    function getDistributionStats() external view returns (uint256 totalDistributed, uint256 distributionCount) {
        return (_totalCouponsDistributed, _couponDistributionCount);
    }

    /**
     * @dev Pause the contract
     */
    function pause() external onlyRole(ADMIN_ROLE) {
        _pause();
    }

    /**
     * @dev Unpause the contract
     */
    function unpause() external onlyRole(ADMIN_ROLE) {
        _unpause();
    }

    /**
     * @dev Override transfer to add pause functionality
     */
    function _beforeTokenTransfer(
        address from,
        address to,
        uint256 amount
    ) internal override whenNotPaused {
        super._beforeTokenTransfer(from, to, amount);
    }

    /**
     * @dev Allow contract to receive ETH for coupon and redemption payments
     */
    receive() external payable {
        // Allow contract to receive ETH
    }

    /**
     * @dev Emergency withdrawal function for admin
     * @param amount The amount to withdraw
     */
    function emergencyWithdraw(uint256 amount) external onlyRole(ADMIN_ROLE) {
        require(amount <= address(this).balance, "Insufficient balance");
        
        (bool success, ) = payable(msg.sender).call{value: amount}("");
        require(success, "Withdrawal failed");
    }
}