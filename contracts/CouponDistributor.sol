// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/security/ReentrancyGuard.sol";
import "@openzeppelin/contracts/utils/math/SafeMath.sol";
import "./BondNFT.sol";
import "./FractionalBond.sol";

/**
 * @title CouponDistributor
 * @dev Automated coupon payment distribution system for fractional bonds
 * Handles scheduled coupon payments and distribution to token holders
 */
contract CouponDistributor is AccessControl, Pausable, ReentrancyGuard {
    using SafeMath for uint256;

    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");
    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");

    struct CouponSchedule {
        uint256 bondTokenId;
        address fractionalBondAddress;
        uint256 nextPaymentDate;
        uint256 couponAmount;
        uint256 paymentsRemaining;
        bool isActive;
        uint256 totalPaid;
        uint256 paymentCount;
    }

    struct PaymentRecord {
        uint256 bondTokenId;
        uint256 paymentDate;
        uint256 amount;
        uint256 recipientCount;
        bool isCompleted;
    }

    BondNFT public immutable bondNFTContract;
    
    // Mapping from bond token ID to coupon schedule
    mapping(uint256 => CouponSchedule) public couponSchedules;
    
    // Mapping from payment ID to payment record
    mapping(uint256 => PaymentRecord) public paymentRecords;
    
    // Counter for payment IDs
    uint256 private _paymentIdCounter;
    
    // Mapping to track bond token IDs with active schedules
    mapping(uint256 => bool) public hasActiveSchedule;
    
    // Array to track all bond IDs for iteration
    uint256[] public activeBondIds;

    event CouponScheduleCreated(
        uint256 indexed 