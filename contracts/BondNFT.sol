// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/AccessControl.sol";
import "@openzeppelin/contracts/security/Pausable.sol";
import "@openzeppelin/contracts/utils/Counters.sol";

/**
 * @title BondNFT
 * @dev ERC-721 contract for representing unique corporate bond issuances
 * Each NFT represents a complete bond issuance that can be fractionalized
 */
contract BondNFT is ERC721, AccessControl, Pausable {
    using Counters for Counters.Counter;

    bytes32 public constant ISSUER_ROLE = keccak256("ISSUER_ROLE");
    bytes32 public constant ADMIN_ROLE = keccak256("ADMIN_ROLE");

    Counters.Counter private _tokenIdCounter;

    struct BondDetails {
        string cusip;           // CUSIP identifier
        string isin;            // ISIN identifier (optional)
        uint256 faceValue;      // Face value in wei (e.g., $1000 = 1000 * 10^18)
        uint256 couponRate;     // Annual coupon rate in basis points (e.g., 500 = 5%)
        uint256 maturityDate;   // Maturity date as Unix timestamp
        uint256 issueDate;      // Issue date as Unix timestamp
        string creditRating;    // Credit rating (e.g., "AAA", "BBB+")
        address issuer;         // Address of the bond issuer
        string issuerName;      // Name of the issuing company
        uint8 paymentFrequency; // 1=Annual, 2=Semi-annual, 4=Quarterly
        bool isActive;          // Whether the bond is currently active
        address fractionalTokenAddress; // Address of the fractional token contract
    }

    // Mapping from token ID to bond details
    mapping(uint256 => BondDetails) private _bondDetails;
    
    // Mapping from CUSIP to token ID for uniqueness check
    mapping(string => uint256) private _cusipToTokenId;
    
    // Mapping to track if a CUSIP exists
    mapping(string => bool) private _cusipExists;

    event BondIssued(
        uint256 indexed tokenId,
        string cusip,
        address indexed issuer,
        uint256 faceValue,
        uint256 maturityDate
    );

    event BondDeactivated(uint256 indexed tokenId, string reason);
    event BondFractionalized(uint256 indexed tokenId, address fractionalTokenAddress);

    constructor() ERC721("BondFlow Pro Bond NFT", "BFPB") {
        _grantRole(DEFAULT_ADMIN_ROLE, msg.sender);
        _grantRole(ADMIN_ROLE, msg.sender);
    }

    /**
     * @dev Issue a new bond NFT
     * @param details The bond details struct
     * @return tokenId The ID of the newly minted bond NFT
     */
    function issueBond(BondDetails memory details) 
        external 
        onlyRole(ISSUER_ROLE) 
        whenNotPaused 
        returns (uint256) 
    {
        require(bytes(details.cusip).length > 0, "CUSIP cannot be empty");
        require(!_cusipExists[details.cusip], "CUSIP already exists");
        require(details.faceValue > 0, "Face value must be greater than 0");
        require(details.maturityDate > block.timestamp, "Maturity date must be in the future");
        require(details.issueDate <= block.timestamp, "Issue date cannot be in the future");
        require(details.couponRate <= 10000, "Coupon rate cannot exceed 100%");
        require(details.paymentFrequency == 1 || details.paymentFrequency == 2 || details.paymentFrequency == 4, 
                "Invalid payment frequency");

        uint256 tokenId = _tokenIdCounter.current();
        _tokenIdCounter.increment();

        // Set bond details
        details.isActive = true;
        details.issuer = msg.sender;
        _bondDetails[tokenId] = details;
        
        // Mark CUSIP as used
        _cusipExists[details.cusip] = true;
        _cusipToTokenId[details.cusip] = tokenId;

        // Mint the NFT to the issuer
        _safeMint(msg.sender, tokenId);

        emit BondIssued(tokenId, details.cusip, msg.sender, details.faceValue, details.maturityDate);

        return tokenId;
    }

    /**
     * @dev Get bond details by token ID
     * @param tokenId The token ID to query
     * @return The bond details struct
     */
    function getBondDetails(uint256 tokenId) external view returns (BondDetails memory) {
        require(_exists(tokenId), "Bond does not exist");
        return _bondDetails[tokenId];
    }

    /**
     * @dev Get token ID by CUSIP
     * @param cusip The CUSIP to query
     * @return The token ID associated with the CUSIP
     */
    function getTokenIdByCusip(string memory cusip) external view returns (uint256) {
        require(_cusipExists[cusip], "CUSIP does not exist");
        return _cusipToTokenId[cusip];
    }

    /**
     * @dev Check if a CUSIP exists
     * @param cusip The CUSIP to check
     * @return Whether the CUSIP exists
     */
    function cusipExists(string memory cusip) external view returns (bool) {
        return _cusipExists[cusip];
    }

    /**
     * @dev Deactivate a bond (e.g., due to default or early redemption)
     * @param tokenId The token ID to deactivate
     * @param reason The reason for deactivation
     */
    function deactivateBond(uint256 tokenId, string memory reason) 
        external 
        onlyRole(ADMIN_ROLE) 
    {
        require(_exists(tokenId), "Bond does not exist");
        require(_bondDetails[tokenId].isActive, "Bond is already inactive");

        _bondDetails[tokenId].isActive = false;
        emit BondDeactivated(tokenId, reason);
    }

    /**
     * @dev Set the fractional token address for a bond
     * @param tokenId The bond token ID
     * @param fractionalTokenAddress The address of the fractional token contract
     */
    function setFractionalTokenAddress(uint256 tokenId, address fractionalTokenAddress) 
        external 
        onlyRole(ADMIN_ROLE) 
    {
        require(_exists(tokenId), "Bond does not exist");
        require(fractionalTokenAddress != address(0), "Invalid fractional token address");
        require(_bondDetails[tokenId].fractionalTokenAddress == address(0), "Fractional token already set");

        _bondDetails[tokenId].fractionalTokenAddress = fractionalTokenAddress;
        emit BondFractionalized(tokenId, fractionalTokenAddress);
    }

    /**
     * @dev Check if a bond is matured
     * @param tokenId The token ID to check
     * @return Whether the bond has matured
     */
    function isBondMatured(uint256 tokenId) external view returns (bool) {
        require(_exists(tokenId), "Bond does not exist");
        return block.timestamp >= _bondDetails[tokenId].maturityDate;
    }

    /**
     * @dev Get the next coupon payment date
     * @param tokenId The token ID to check
     * @return The next coupon payment timestamp
     */
    function getNextCouponDate(uint256 tokenId) external view returns (uint256) {
        require(_exists(tokenId), "Bond does not exist");
        
        BondDetails memory bond = _bondDetails[tokenId];
        uint256 paymentInterval = 365 days / bond.paymentFrequency;
        uint256 timeSinceIssue = block.timestamp - bond.issueDate;
        uint256 paymentsPassed = timeSinceIssue / paymentInterval;
        
        return bond.issueDate + ((paymentsPassed + 1) * paymentInterval);
    }

    /**
     * @dev Grant issuer role to an address
     * @param issuer The address to grant issuer role
     */
    function grantIssuerRole(address issuer) external onlyRole(ADMIN_ROLE) {
        grantRole(ISSUER_ROLE, issuer);
    }

    /**
     * @dev Revoke issuer role from an address
     * @param issuer The address to revoke issuer role
     */
    function revokeIssuerRole(address issuer) external onlyRole(ADMIN_ROLE) {
        revokeRole(ISSUER_ROLE, issuer);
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
     * @dev Get the total number of bonds issued
     * @return The total supply of bond NFTs
     */
    function totalSupply() external view returns (uint256) {
        return _tokenIdCounter.current();
    }

    /**
     * @dev Override supportsInterface to include AccessControl
     */
    function supportsInterface(bytes4 interfaceId) 
        public 
        view 
        override(ERC721, AccessControl) 
        returns (bool) 
    {
        return super.supportsInterface(interfaceId);
    }

    /**
     * @dev Override _beforeTokenTransfer to add pause functionality
     */
    function _beforeTokenTransfer(
        address from,
        address to,
        uint256 tokenId,
        uint256 batchSize
    ) internal override whenNotPaused {
        super._beforeTokenTransfer(from, to, tokenId, batchSize);
    }
}