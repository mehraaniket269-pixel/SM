import { expect } from "chai";
import { ethers } from "hardhat";
import { BondNFT } from "../../typechain-types";
import { SignerWithAddress } from "@nomiclabs/hardhat-ethers/signers";

describe("BondNFT", function () {
  let bondNFT: BondNFT;
  let owner: SignerWithAddress;
  let issuer: SignerWithAddress;
  let user: SignerWithAddress;

  const sampleBondDetails = {
    cusip: "12345678",
    isin: "US1234567890",
    faceValue: ethers.parseEther("1000"), // $1000
    couponRate: 500, // 5%
    maturityDate: Math.floor(Date.now() / 1000) + (365 * 24 * 60 * 60), // 1 year from now
    issueDate: Math.floor(Date.now() / 1000),
    creditRating: "AAA",
    issuer: ethers.ZeroAddress, // Will be set by contract
    issuerName: "Test Corporation",
    paymentFrequency: 2, // Semi-annual
    isActive: true,
    fractionalTokenAddress: ethers.ZeroAddress
  };

  beforeEach(async function () {
    [owner, issuer, user] = await ethers.getSigners();

    const BondNFTFactory = await ethers.getContractFactory("BondNFT");
    bondNFT = await BondNFTFactory.deploy();
    await bondNFT.waitForDeployment();

    // Grant issuer role
    const ISSUER_ROLE = await bondNFT.ISSUER_ROLE();
    await bondNFT.grantRole(ISSUER_ROLE, issuer.address);
  });

  describe("Deployment", function () {
    it("Should set the correct name and symbol", async function () {
      expect(await bondNFT.name()).to.equal("BondFlow Pro Bond NFT");
      expect(await bondNFT.symbol()).to.equal("BFPB");
    });

    it("Should grant admin role to deployer", async function () {
      const ADMIN_ROLE = await bondNFT.ADMIN_ROLE();
      expect(await bondNFT.hasRole(ADMIN_ROLE, owner.address)).to.be.true;
    });
  });

  describe("Bond Issuance", function () {
    it("Should issue a bond successfully", async function () {
      const tx = await bondNFT.connect(issuer).issueBond(sampleBondDetails);
      const receipt = await tx.wait();

      expect(receipt?.status).to.equal(1);
      expect(await bondNFT.totalSupply()).to.equal(1);
      expect(await bondNFT.ownerOf(0)).to.equal(issuer.address);
    });

    it("Should emit BondIssued event", async function () {
      await expect(bondNFT.connect(issuer).issueBond(sampleBondDetails))
        .to.emit(bondNFT, "BondIssued")
        .withArgs(0, sampleBondDetails.cusip, issuer.address, sampleBondDetails.faceValue, sampleBondDetails.maturityDate);
    });

    it("Should prevent duplicate CUSIP", async function () {
      await bondNFT.connect(issuer).issueBond(sampleBondDetails);
      
      await expect(bondNFT.connect(issuer).issueBond(sampleBondDetails))
        .to.be.revertedWith("CUSIP already exists");
    });

    it("Should reject invalid bond details", async function () {
      // Empty CUSIP
      const invalidBond1 = { ...sampleBondDetails, cusip: "" };
      await expect(bondNFT.connect(issuer).issueBond(invalidBond1))
        .to.be.revertedWith("CUSIP cannot be empty");

      // Zero face value
      const invalidBond2 = { ...sampleBondDetails, faceValue: 0 };
      await expect(bondNFT.connect(issuer).issueBond(invalidBond2))
        .to.be.revertedWith("Face value must be greater than 0");

      // Past maturity date
      const invalidBond3 = { ...sampleBondDetails, maturityDate: Math.floor(Date.now() / 1000) - 1000 };
      await expect(bondNFT.connect(issuer).issueBond(invalidBond3))
        .to.be.revertedWith("Maturity date must be in the future");

      // Invalid payment frequency
      const invalidBond4 = { ...sampleBondDetails, paymentFrequency: 3 };
      await expect(bondNFT.connect(issuer).issueBond(invalidBond4))
        .to.be.revertedWith("Invalid payment frequency");
    });

    it("Should only allow issuers to issue bonds", async function () {
      await expect(bondNFT.connect(user).issueBond(sampleBondDetails))
        .to.be.revertedWith("AccessControl:");
    });
  });

  describe("Bond Details", function () {
    beforeEach(async function () {
      await bondNFT.connect(issuer).issueBond(sampleBondDetails);
    });

    it("Should return correct bond details", async function () {
      const details = await bondNFT.getBondDetails(0);
      
      expect(details.cusip).to.equal(sampleBondDetails.cusip);
      expect(details.faceValue).to.equal(sampleBondDetails.faceValue);
      expect(details.couponRate).to.equal(sampleBondDetails.couponRate);
      expect(details.issuer).to.equal(issuer.address);
      expect(details.isActive).to.be.true;
    });

    it("Should find token ID by CUSIP", async function () {
      const tokenId = await bondNFT.getTokenIdByCusip(sampleBondDetails.cusip);
      expect(tokenId).to.equal(0);
    });

    it("Should check CUSIP existence", async function () {
      expect(await bondNFT.cusipExists(sampleBondDetails.cusip)).to.be.true;
      expect(await bondNFT.cusipExists("nonexistent")).to.be.false;
    });

    it("Should calculate next coupon date correctly", async function () {
      const nextCouponDate = await bondNFT.getNextCouponDate(0);
      const expectedDate = sampleBondDetails.issueDate + (365 * 24 * 60 * 60 / 2); // Semi-annual
      
      expect(nextCouponDate).to.be.closeTo(expectedDate, 86400); // Within 1 day
    });

    it("Should check bond maturity status", async function () {
      expect(await bondNFT.isBondMatured(0)).to.be.false;
    });
  });

  describe("Bond Management", function () {
    beforeEach(async function () {
      await bondNFT.connect(issuer).issueBond(sampleBondDetails);
    });

    it("Should deactivate bond", async function () {
      const reason = "Default";
      await expect(bondNFT.deactivateBond(0, reason))
        .to.emit(bondNFT, "BondDeactivated")
        .withArgs(0, reason);

      const details = await bondNFT.getBondDetails(0);
      expect(details.isActive).to.be.false;
    });

    it("Should set fractional token address", async function () {
      const fractionalTokenAddress = user.address; // Mock address
      
      await expect(bondNFT.setFractionalTokenAddress(0, fractionalTokenAddress))
        .to.emit(bondNFT, "BondFractionalized")
        .withArgs(0, fractionalTokenAddress);

      const details = await bondNFT.getBondDetails(0);
      expect(details.fractionalTokenAddress).to.equal(fractionalTokenAddress);
    });

    it("Should prevent setting fractional token address twice", async function () {
      await bondNFT.setFractionalTokenAddress(0, user.address);
      
      await expect(bondNFT.setFractionalTokenAddress(0, user.address))
        .to.be.revertedWith("Fractional token already set");
    });

    it("Should only allow admin to manage bonds", async function () {
      await expect(bondNFT.connect(user).deactivateBond(0, "test"))
        .to.be.revertedWith("AccessControl:");

      await expect(bondNFT.connect(user).setFractionalTokenAddress(0, user.address))
        .to.be.revertedWith("AccessControl:");
    });
  });

  describe("Access Control", function () {
    it("Should grant and revoke issuer role", async function () {
      const ISSUER_ROLE = await bondNFT.ISSUER_ROLE();
      
      await bondNFT.grantIssuerRole(user.address);
      expect(await bondNFT.hasRole(ISSUER_ROLE, user.address)).to.be.true;

      await bondNFT.revokeIssuerRole(user.address);
      expect(await bondNFT.hasRole(ISSUER_ROLE, user.address)).to.be.false;
    });

    it("Should only allow admin to manage roles", async function () {
      await expect(bondNFT.connect(user).grantIssuerRole(user.address))
        .to.be.revertedWith("AccessControl:");
    });
  });

  describe("Pausable", function () {
    it("Should pause and unpause contract", async function () {
      await bondNFT.pause();
      
      await expect(bondNFT.connect(issuer).issueBond(sampleBondDetails))
        .to.be.revertedWith("Pausable: paused");

      await bondNFT.unpause();
      
      await expect(bondNFT.connect(issuer).issueBond(sampleBondDetails))
        .to.not.be.reverted;
    });

    it("Should only allow admin to pause", async function () {
      await expect(bondNFT.connect(user).pause())
        .to.be.revertedWith("AccessControl:");
    });
  });
});