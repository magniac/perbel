// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console} from "lib/forge-std/src/Test.sol";
import {MockUSDC} from "../src/MockUSDC.sol";
import {LSMRMarket} from "../src/LSMRMarket.sol";
import {MarketFactory} from "../src/MarketFactory.sol";

contract LSMRMarketTest is Test {
    MockUSDC usdc;
    MarketFactory factory;
    LSMRMarket market;

    address admin = address(this);
    address trader = address(0xBEEF);

    uint256 constant INITIAL_B = 100e18; // 100 USDC in 18 decimals
    uint256 constant SCALE_18 = 1e18;

    function setUp() public {
        usdc = new MockUSDC();
        factory = new MarketFactory(address(usdc), INITIAL_B);

        // Fund factory treasury
        usdc.mint(address(this), 10_000e6);
        usdc.approve(address(factory), 10_000e6);
        factory.fundTreasury(10_000e6);

        // Propose and approve a market
        factory.proposeMarket("Do aliens exist?");
        factory.approveMarket(0);

        address[] memory markets = factory.getMarkets();
        market = LSMRMarket(markets[0]);

        // Fund trader
        usdc.mint(trader, 100_000e6);
        vm.prank(trader);
        usdc.approve(address(market), type(uint256).max);
    }

    function testInitialPricesAreEqual() public view {
        (uint256 yesPrice, uint256 noPrice) = market.getPrice();
        // At initialization (sY=0, sN=0), prices should be 0.5 each
        assertApproxEqAbs(yesPrice, 5e17, 1e15, "YES price should be ~0.5");
        assertApproxEqAbs(noPrice, 5e17, 1e15, "NO price should be ~0.5");
    }

    function testPricesBoundedAndSumToOne() public {
        // Buy some YES shares
        vm.prank(trader);
        market.buy(true, 50e18);

        (uint256 yesPrice, uint256 noPrice) = market.getPrice();

        // Prices should sum to 1
        assertApproxEqAbs(yesPrice + noPrice, SCALE_18, 1e14, "Prices should sum to 1");

        // Both prices in (0, 1)
        assertGt(yesPrice, 0, "YES price > 0");
        assertLt(yesPrice, SCALE_18, "YES price < 1");
        assertGt(noPrice, 0, "NO price > 0");
        assertLt(noPrice, SCALE_18, "NO price < 1");

        // Buy some NO shares too
        vm.prank(trader);
        market.buy(false, 30e18);

        (yesPrice, noPrice) = market.getPrice();
        assertApproxEqAbs(yesPrice + noPrice, SCALE_18, 1e14, "Prices should sum to 1 after mixed trades");
        assertGt(yesPrice, 0);
        assertLt(yesPrice, SCALE_18);
        assertGt(noPrice, 0);
        assertLt(noPrice, SCALE_18);
    }

    function testCostFunctionSymmetry() public {
        // Record initial balance
        uint256 balBefore = usdc.balanceOf(trader);

        // Buy 10 YES shares
        vm.prank(trader);
        market.buy(true, 10e18);

        // Sell 10 YES shares
        vm.prank(trader);
        market.sell(true, 10e18);

        uint256 balAfter = usdc.balanceOf(trader);

        // Should get back approximately the same amount (minus rounding)
        // The difference should be at most a few units of USDC (6 decimals)
        uint256 diff = balBefore > balAfter ? balBefore - balAfter : balAfter - balBefore;
        assertLt(diff, 3, "Buy then sell should return ~same USDC (rounding error only)");
    }

    function testBuyIncreasesPrice() public {
        (uint256 yesBefore,) = market.getPrice();

        vm.prank(trader);
        market.buy(true, 20e18);

        (uint256 yesAfter,) = market.getPrice();
        assertGt(yesAfter, yesBefore, "Buying YES should increase YES price");
    }

    function testSellDecreasesPrice() public {
        // First buy
        vm.prank(trader);
        market.buy(true, 20e18);

        (uint256 yesBefore,) = market.getPrice();

        // Then sell
        vm.prank(trader);
        market.sell(true, 10e18);

        (uint256 yesAfter,) = market.getPrice();
        assertLt(yesAfter, yesBefore, "Selling YES should decrease YES price");
    }

    function testCannotSellMoreThanOutstanding() public {
        vm.prank(trader);
        market.buy(true, 5e18);

        vm.expectRevert("LSMRMarket: insufficient YES shares");
        vm.prank(trader);
        market.sell(true, 10e18);
    }

    function testZeroSharesBuyReverts() public {
        vm.expectRevert("LSMRMarket: zero shares");
        vm.prank(trader);
        market.buy(true, 0);
    }

    function testSubsidySufficiency() public {
        // Worst case: all buys on one side. The market vault should never go negative.
        // Buy a large amount of YES shares
        usdc.mint(trader, 1_000_000e6);
        vm.prank(trader);
        usdc.approve(address(market), type(uint256).max);

        vm.prank(trader);
        market.buy(true, 500e18);

        // Market USDC balance should be >= 0 (subsidy covers the LMSR liability)
        uint256 marketBal = usdc.balanceOf(address(market));
        assertGt(marketBal, 0, "Market should have positive USDC balance");
    }
}
