import { expect } from "chai";
import { ethers } from "hardhat";
import { BondNFT, FractionalBond } from "../../typechain-types";
import { SignerWithAddress } from "@nomiclabs/hardhat-ethers/signers";

describe("FractionalBond", function () {
  let bondNFT: BondNFT;
  let fractionalBond: FractionalBond;
  let owner: SignerWithAddress;
  let issuer: SignerWithAddress;
  let investor1: SignerWithAddress;
  let investor2: SignerWithAddress;

  const bondTokenId = 0;
  const totalFractions = 1000;
  const faceValue = ethers.parseEther("1000"); // $1000

  const sampleBondDetails = {
    cusip: "12345678",
    isin: "US1234567890",
    faceValue: faceValue,
    couponRate: 500, // 5%
    maturityDate: Math.floor(Date.now() / 1000) + (365 * 24 * 60 * 60), // 1 year from now
    issueDate: Math.floor(Date.now() / 1000),
    creditRating: "AAA",
    issuer: ethers.ZeroAddress,
    issuerName: "Test Corporation",
    paymentFrequency: 2, // Semi-annual
    isActive: true,
    fractionalTokenAddress: ethers.ZeroAddress
  };

  beforeEach(async function () {
    [owner, issuer, investor1, investor2] = await ethers.getSigners();

    // Deploy BondNFT contract
    const BondNFTFactory = await ethers.getContractFactory("BondNFT");
    bondNFT = await BondNFTFactory.deploy();
    await bondNFT.waitForDeployment();

    // Grant issuer role and issue a bond
    const ISSUER_ROLE = await bondNFT.ISSUER_ROLE();
    await bondNFT.grantRole(ISSUER_ROLE, issuer.address);
    await bondNFT.connect(issuer).issueBond(sampleBondDetails);

    // Deploy FractionalBond contract
    const FractionalBondFactory = await ethers.getContractFactory("FractionalBond");
    fractionalBond = await FractionalBondFactory.deploy(
      "Test Bond Fractions",
      "TBF",
      await bondNFT.getAddress(),
      bondTokenId,
      totalFractions
    );
    await fractionalBond.waitForDeployment();

    // Update bond NFT with fractional token address
    await bondNFT.setFractionalTokenAddress(bondTokenId, await fractionalBond.getAddress());
  });

  describe("Deployment", function () {
    it("Should set correct parameters", async function () {
      expect(await fractionalBond.name()).to.equal("Test Bond Fractions");
      expect(await fractionalBond.symbol()).to.equal("TBF");
      expect(await fractionalBond.underlyingBondId()).to.equal(bondTokenId);
      expect(await fractionalBond.totalFractions()).to.equal(totalFractions);
      expect(await fractionalBond.fractionValue()).to.equal(faceValue / BigInt(totalFractions));
    });

    it("Should link to correct underlying bond", async function () {
      const bondDetails = await fractionalBond.getUnderlyingBondDetails();
      expect(bondDetails.cusip).to.equal(sampleBondDetails.cusip);
      expect(bondDetails.faceValue).to.equal(sampleBondDetails.faceValue);
    });

    it("Should calculate total value correctly", async function () {
      expect(await fractionalBond.getTotalValue()).to.equal(faceValue);
    });
  });

  describe("Token Minting", function () {
    it("Should mint tokens successfully", async function () {
      const mintAmount = 100;
      await fractionalBond.mint(investor1.address, mintAmount);

      expect(await fractionalBond.balanceOf(investor1.address)).to.equal(mintAmount);
      expect(await fractionalBond.totalSupply()).to.equal(mintAmount);
    });

    it("Should not exceed total fractions", async function () {
      await expect(fractionalBond.mint(investor1.address, totalFractions + 1))
        .to.be.revertedWith("Cannot exceed total fractions");
    });

    it("Should only allow minter role to mint", async function () {
      await expect(fractionalBond.connect(investor1).mint(investor1.address, 100))
        .to.be.revertedWith("AccessControl:");
    });

    it("Should calculate token value correctly", async function () {
      const tokenAmount = 100;
      const expectedValue = (faceValue * BigInt(tokenAmount)) / BigInt(totalFractions);
      
      expect(await fractionalBond.calculateTokenValue(tokenAmount)).to.equal(expectedValue);
    });
  });

  describe("Coupon Distribution", function () {
    beforeEach(async function () {
      // Mint tokens to investors
      await fractionalBond.mint(investor1.address, 600); // 60%
      await fractionalBond.mint(investor2.address, 400); // 40%
    });

    it("Should distribute coupons successfully", async function () {
      const couponAmount = ethers.parseEther("50"); // $50 coupon
      
      await expect(fractionalBond.distributeCoupon(couponAmount, { value: couponAmount }))
        .to.emit(fractionalBond, "CouponDistributed");

      const [totalDistributed, distributionCount] = await fractionalBond.getDistributionStats();
      expect(totalDistributed).to.equal(couponAmount);
      expect(distributionCount).to.equal(1);
    });

    it("Should allow investors to claim coupons", async function () {
      const couponAmount = ethers.parseEther("50");
      await fractionalBond.distributeCoupon(couponAmount, { value: couponAmount });

      const investor1BalanceBefore = await ethers.provider.getBalance(investor1.address);
      
      const tx = await fractionalBond.claimCoupon(investor1.address);
      const receipt = await tx.wait();
      const gasUsed = receipt!.gasUsed * receipt!.gasPrice;

      const investor1BalanceAfter = await ethers.provider.getBalance(investor1.address);
      
      // Investor1 should receive 60% of the coupon (minus gas)
      const expectedCoupon = (couponAmount * 600n) / 1000n;
      expect(investor1BalanceAfter + gasUsed - investor1BalanceBefore).to.be.closeTo(expectedCoupon, ethers.parseEther("0.01"));
    });

    it("Should track coupon claims correctly", async function () {
      const couponAmount = ethers.parseEther("50");
      await fractionalBond.distributeCoupon(couponAmount, { value: couponAmount });

      const [lastClaim1, availableClaims1] = await fractionalBond.getCouponInfo(investor1.address);
      expect(lastClaim1).to.equal(0);
      expect(availableClaims1).to.equal(1);

      await fractionalBond.claimCoupon(investor1.address);

      const [lastClaim2, availableClaims2] = await fractionalBond.getCouponInfo(investor1.address);
      expect(lastClaim2).to.equal(1);
      expect(availableClaims2).to.equal(0);
    });

    it("Should require matching ETH value for distribution", async function () {
      const couponAmount = ethers.parseEther("50");
      
      await expect(fractionalBond.distributeCoupon(couponAmount, { value: ethers.parseEther("40") }))
        .to.be.revertedWith("Sent value must match coupon amount");
    });
  });

  describe("Bond Redemption", function () {
    beforeEach(async function () {
      await fractionalBond.mint(investor1.address, 600);
      await fractionalBond.mint(investor2.address, 400);

      // Fast forward time to maturity
      await ethers.provider.send("evm_increaseTime", [366 * 24 * 60 * 60]); // 366 days
      await ethers.provider.send("evm_mine", []);
    });

    it("Should redeem bond at maturity", async function () {
      const redemptionAmount = faceValue;
      
      await expect(fractionalBond.redeemBond(redemptionAmount, { value: redemptionAmount }))
        .to.emit(fractionalBond, "BondRedeemed")
        .withArgs(redemptionAmount, redemptionAmount / 1000n);

      const [isRedeemed, amount] = await fractionalBond.getRedemptionInfo();
      expect(isRedeemed).to.be.true;
      expect(amount).to.equal(redemptionAmount);
    });

    it("Should allow investors to claim redemption", async function () {
      const redemptionAmount = faceValue;
      await fractionalBond.redeemBond(redemptionAmount, { value: redemptionAmount });

      const investor1BalanceBefore = await ethers.provider.getBalance(investor1.address);
      
      await expect(fractionalBond.claimRedemption(investor1.address))
        .to.emit(fractionalBond, "RedemptionClaimed");

      const investor1BalanceAfter = await ethers.provider.getBalance(investor1.address);
      
      // Investor1 should receive 60% of redemption amount
      const expectedRedemption = (redemptionAmount * 600n) / 1000n;
      expect(investor1BalanceAfter - investor1BalanceBefore).to.be.closeTo(expectedRedemption, ethers.parseEther("0.01"));

      // Tokens should be burned
      expect(await fractionalBond.balanceOf(investor1.address)).to.equal(0);
    });

    it("Should not allow redemption before maturity", async function () {
      // Reset time
      await ethers.provider.send("evm_increaseTime", [-366 * 24 * 60 * 60]);
      await ethers.provider.send("evm_mine", []);

      await expect(fractionalBond.redeemBond(faceValue, { value: faceValue }))
        .to.be.revertedWith("Bond has not matured yet");
    });

    it("Should not allow double redemption", async function () {
      await fractionalBond.redeemBond(faceValue, { value: faceValue });
      
      await expect(fractionalBond.redeemBond(faceValue, { value: faceValue }))
        .to.be.revertedWith("Bond already redeemed");
    });
  });

  describe("Access Control", function () {
    it("Should only allow admin to distribute coupons", async function () {
      await fractionalBond.mint(investor1.address, 100);
      
      await expect(fractionalBond.connect(investor1).distributeCoupon(ethers.parseEther("10"), { value: ethers.parseEther("10") }))
        .to.be.revertedWith("AccessControl:");
    });

    it("Should only allow admin to redeem bond", async function () {
      await expect(fractionalBond.connect(investor1).redeemBond(faceValue, { value: faceValue }))
        .to.be.revertedWith("AccessControl:");
    });

    it("Should allow admin to burn tokens", async function () {
      await fractionalBond.mint(investor1.address, 100);
      await fractionalBond.burn(investor1.address, 50);
      
      expect(await fractionalBond.balanceOf(investor1.address)).to.equal(50);
    });
  });

  describe("Pausable", function () {
    it("Should pause and unpause transfers", async function () {
      await fractionalBond.mint(investor1.address, 100);
      
      await fractionalBond.pause();
      
      await expect(fractionalBond.connect(investor1).transfer(investor2.address, 50))
        .to.be.revertedWith("Pausable: paused");

      await fractionalBond.unpause();
      
      await expect(fractionalBond.connect(investor1).transfer(investor2.address, 50))
        .to.not.be.reverted;
    });
  });

  describe("Emergency Functions", function () {
    it("Should allow emergency withdrawal", async function () {
      // Send some ETH to contract
      await owner.sendTransaction({
        to: await fractionalBond.getAddress(),
        value: ethers.parseEther("1")
      });

      const contractBalance = await ethers.provider.getBalance(await fractionalBond.getAddress());
      expect(contractBalance).to.equal(ethers.parseEther("1"));

      await fractionalBond.emergencyWithdraw(ethers.parseEther("0.5"));
      
      const newBalance = await ethers.provider.getBalance(await fractionalBond.getAddress());
      expect(newBalance).to.equal(ethers.parseEther("0.5"));
    });
  });
});