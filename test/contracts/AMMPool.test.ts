import { expect } from "chai";
import { ethers } from "hardhat";
import { Contract, Signer } from "ethers";

describe("AMMPool", function () {
  let ammPool: Contract;
  let bondToken: Contract;
  let stablecoin: Contract;
  let owner: Signer;
  let user1: Signer;
  let user2: Signer;

  const INITIAL_BOND_SUPPLY = ethers.parseEther("1000000");
  const INITIAL_STABLECOIN_SUPPLY = ethers.parseEther("1000000");

  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();

    // Deploy mock ERC20 tokens
    const MockERC20 = await ethers.getContractFactory("MockERC20");
    bondToken = await MockERC20.deploy("Bond Token", "BOND", INITIAL_BOND_SUPPLY);
    stablecoin = await MockERC20.deploy("USD Coin", "USDC", INITIAL_STABLECOIN_SUPPLY);

    // Deploy AMM Pool
    const AMMPool = await ethers.getContractFactory("AMMPool");
    ammPool = await AMMPool.deploy(
      await bondToken.getAddress(),
      await stablecoin.getAddress(),
      "Bond-USDC LP",
      "BOND-USDC"
    );

    // Transfer tokens to users
    await bondToken.transfer(await user1.getAddress(), ethers.parseEther("10000"));
    await bondToken.transfer(await user2.getAddress(), ethers.parseEther("10000"));
    await stablecoin.transfer(await user1.getAddress(), ethers.parseEther("10000"));
    await stablecoin.transfer(await user2.getAddress(), ethers.parseEther("10000"));

    // Approve AMM pool to spend tokens
    await bondToken.connect(user1).approve(await ammPool.getAddress(), ethers.MaxUint256);
    await bondToken.connect(user2).approve(await ammPool.getAddress(), ethers.MaxUint256);
    await stablecoin.connect(user1).approve(await ammPool.getAddress(), ethers.MaxUint256);
    await stablecoin.connect(user2).approve(await ammPool.getAddress(), ethers.MaxUint256);
  });

  describe("Deployment", function () {
    it("Should set the correct token addresses", async function () {
      expect(await ammPool.bondToken()).to.equal(await bondToken.getAddress());
      expect(await ammPool.stablecoin()).to.equal(await stablecoin.getAddress());
    });

    it("Should set the correct initial fee rate", async function () {
      expect(await ammPool.feeRate()).to.equal(30); // 0.3%
    });

    it("Should set the correct owner", async function () {
      expect(await ammPool.owner()).to.equal(await owner.getAddress());
    });
  });

  describe("Add Liquidity", function () {
    it("Should add initial liquidity correctly", async function () {
      const bondAmount = ethers.parseEther("1000");
      const stablecoinAmount = ethers.parseEther("1000");

      await expect(
        ammPool.connect(user1).addLiquidity(bondAmount, stablecoinAmount)
      ).to.emit(ammPool, "LiquidityAdded");

      expect(await ammPool.bondReserve()).to.equal(bondAmount);
      expect(await ammPool.stablecoinReserve()).to.equal(stablecoinAmount);
      expect(await ammPool.balanceOf(await user1.getAddress())).to.be.gt(0);
    });

    it("Should maintain ratio for subsequent liquidity", async function () {
      // Add initial liquidity
      await ammPool.connect(user1).addLiquidity(
        ethers.parseEther("1000"),
        ethers.parseEther("1000")
      );

      // Add more liquidity maintaining ratio
      const bondAmount = ethers.parseEther("500");
      const stablecoinAmount = ethers.parseEther("500");

      await ammPool.connect(user2).addLiquidity(bondAmount, stablecoinAmount);

      expect(await ammPool.bondReserve()).to.equal(ethers.parseEther("1500"));
      expect(await ammPool.stablecoinReserve()).to.equal(ethers.parseEther("1500"));
    });

    it("Should revert with zero amounts", async function () {
      await expect(
        ammPool.connect(user1).addLiquidity(0, ethers.parseEther("1000"))
      ).to.be.revertedWith("Invalid amounts");

      await expect(
        ammPool.connect(user1).addLiquidity(ethers.parseEther("1000"), 0)
      ).to.be.revertedWith("Invalid amounts");
    });
  });

  describe("Remove Liquidity", function () {
    beforeEach(async function () {
      // Add initial liquidity
      await ammPool.connect(user1).addLiquidity(
        ethers.parseEther("1000"),
        ethers.parseEther("1000")
      );
    });

    it("Should remove liquidity correctly", async function () {
      const lpTokens = await ammPool.balanceOf(await user1.getAddress());
      const halfLpTokens = lpTokens / 2n;

      await expect(
        ammPool.connect(user1).removeLiquidity(halfLpTokens)
      ).to.emit(ammPool, "LiquidityRemoved");

      expect(await ammPool.balanceOf(await user1.getAddress())).to.equal(halfLpTokens);
    });

    it("Should revert with insufficient LP tokens", async function () {
      const lpTokens = await ammPool.balanceOf(await user1.getAddress());
      const excessTokens = lpTokens + ethers.parseEther("1");

      await expect(
        ammPool.connect(user1).removeLiquidity(excessTokens)
      ).to.be.revertedWith("Insufficient LP tokens");
    });
  });

  describe("Swapping", function () {
    beforeEach(async function () {
      // Add initial liquidity
      await ammPool.connect(user1).addLiquidity(
        ethers.parseEther("1000"),
        ethers.parseEther("1000")
      );
    });

    it("Should swap bond tokens for stablecoins", async function () {
      const bondAmount = ethers.parseEther("10");
      const expectedStablecoinOut = await ammPool.getAmountOut(
        bondAmount,
        await ammPool.bondReserve(),
        await ammPool.stablecoinReserve()
      );

      await expect(
        ammPool.connect(user2).swapBondForStablecoin(bondAmount)
      ).to.emit(ammPool, "Swap");

      expect(expectedStablecoinOut).to.be.gt(0);
    });

    it("Should swap stablecoins for bond tokens", async function () {
      const stablecoinAmount = ethers.parseEther("10");
      const expectedBondOut = await ammPool.getAmountOut(
        stablecoinAmount,
        await ammPool.stablecoinReserve(),
        await ammPool.bondReserve()
      );

      await expect(
        ammPool.connect(user2).swapStablecoinForBond(stablecoinAmount)
      ).to.emit(ammPool, "Swap");

      expect(expectedBondOut).to.be.gt(0);
    });

    it("Should revert swap with zero amount", async function () {
      await expect(
        ammPool.connect(user2).swapBondForStablecoin(0)
      ).to.be.revertedWith("Invalid bond amount");

      await expect(
        ammPool.connect(user2).swapStablecoinForBond(0)
      ).to.be.revertedWith("Invalid stablecoin amount");
    });

    it("Should respect slippage in swaps", async function () {
      const bondAmount = ethers.parseEther("100"); // Large swap for slippage
      const stablecoinOut = await ammPool.getAmountOut(
        bondAmount,
        await ammPool.bondReserve(),
        await ammPool.stablecoinReserve()
      );

      // Should get less than 1:1 due to slippage and fees
      expect(stablecoinOut).to.be.lt(bondAmount);
    });
  });

  describe("Price Discovery", function () {
    beforeEach(async function () {
      // Add initial liquidity at 1:1 ratio
      await ammPool.connect(user1).addLiquidity(
        ethers.parseEther("1000"),
        ethers.parseEther("1000")
      );
    });

    it("Should return correct price", async function () {
      const price = await ammPool.getPrice();
      expect(price).to.equal(ethers.parseEther("1")); // 1:1 ratio
    });

    it("Should update price after swaps", async function () {
      // Swap to change the ratio
      await ammPool.connect(user2).swapBondForStablecoin(ethers.parseEther("100"));

      const newPrice = await ammPool.getPrice();
      expect(newPrice).to.be.lt(ethers.parseEther("1")); // Price should decrease
    });
  });

  describe("Fee Management", function () {
    it("Should allow owner to update fee rate", async function () {
      const newFeeRate = 50; // 0.5%
      await expect(ammPool.connect(owner).updateFeeRate(newFeeRate))
        .to.emit(ammPool, "FeeRateUpdated")
        .withArgs(30, newFeeRate);

      expect(await ammPool.feeRate()).to.equal(newFeeRate);
    });

    it("Should revert fee update from non-owner", async function () {
      await expect(
        ammPool.connect(user1).updateFeeRate(50)
      ).to.be.revertedWith("Ownable: caller is not the owner");
    });

    it("Should revert with fee rate too high", async function () {
      await expect(
        ammPool.connect(owner).updateFeeRate(1001) // > 10%
      ).to.be.revertedWith("Fee rate too high");
    });
  });

  describe("Emergency Controls", function () {
    beforeEach(async function () {
      await ammPool.connect(user1).addLiquidity(
        ethers.parseEther("1000"),
        ethers.parseEther("1000")
      );
    });

    it("Should allow owner to emergency pause", async function () {
      await expect(ammPool.connect(owner).setEmergencyPause(true))
        .to.emit(ammPool, "EmergencyPause")
        .withArgs(true);

      await expect(
        ammPool.connect(user2).swapBondForStablecoin(ethers.parseEther("10"))
      ).to.be.revertedWith("Emergency pause active");
    });

    it("Should allow owner to pause contract", async function () {
      await ammPool.connect(owner).pause();

      await expect(
        ammPool.connect(user2).swapBondForStablecoin(ethers.parseEther("10"))
      ).to.be.revertedWith("Pausable: paused");
    });
  });

  describe("Pool Information", function () {
    beforeEach(async function () {
      await ammPool.connect(user1).addLiquidity(
        ethers.parseEther("1000"),
        ethers.parseEther("1000")
      );
    });

    it("Should return correct pool information", async function () {
      const poolInfo = await ammPool.getPoolInfo();
      
      expect(poolInfo._bondReserve).to.equal(ethers.parseEther("1000"));
      expect(poolInfo._stablecoinReserve).to.equal(ethers.parseEther("1000"));
      expect(poolInfo._totalLPTokens).to.be.gt(0);
      expect(poolInfo._feeRate).to.equal(30);
    });

    it("Should calculate impermanent loss", async function () {
      // Make a large swap to create price imbalance
      await ammPool.connect(user2).swapBondForStablecoin(ethers.parseEther("200"));
      
      const impermanentLoss = await ammPool.calculateImpermanentLoss();
      expect(impermanentLoss).to.be.gt(0);
    });
  });
});