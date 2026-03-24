// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console} from "lib/forge-std/src/Test.sol";
import {MockUSDC} from "../src/MockUSDC.sol";
import {PlatformVault} from "../src/PlatformVault.sol";
import {LSMRMarket} from "../src/LSMRMarket.sol";
import {MarketFactory} from "../src/MarketFactory.sol";

contract PlatformVaultTest is Test {
    MockUSDC usdc;
    PlatformVault vault;
    MarketFactory factory;
    LSMRMarket market;

    address admin = address(this);
    address user1 = address(0xABCD);

    uint256 constant INITIAL_B = 100e18;

    function setUp() public {
        usdc = new MockUSDC();
        vault = new PlatformVault(address(usdc));
        factory = new MarketFactory(address(usdc), INITIAL_B);

        // Fund factory treasury
        usdc.mint(admin, 1_000_000e6);
        usdc.approve(address(factory), 1_000_000e6);
        factory.fundTreasury(500_000e6);

        // Create a market
        factory.proposeMarket("Test market");
        factory.approveMarket(0);
        address[] memory markets = factory.getMarkets();
        market = LSMRMarket(markets[0]);
    }

    function testDeposit() public {
        usdc.approve(address(vault), 1000e6);
        vault.deposit(user1, 1000e6);

        assertEq(vault.getBalance(user1), 1000e6);
        assertEq(usdc.balanceOf(address(vault)), 1000e6);
    }

    function testWithdraw() public {
        usdc.approve(address(vault), 1000e6);
        vault.deposit(user1, 1000e6);

        vault.withdraw(user1, 400e6);
        assertEq(vault.getBalance(user1), 600e6);
    }

    function testWithdrawInsufficientReverts() public {
        usdc.approve(address(vault), 100e6);
        vault.deposit(user1, 100e6);

        vm.expectRevert("PlatformVault: insufficient balance");
        vault.withdraw(user1, 200e6);
    }

    function testOnlyAdminCanDeposit() public {
        vm.prank(user1);
        vm.expectRevert("PlatformVault: not admin");
        vault.deposit(user1, 100e6);
    }

    function testBuyForUser() public {
        // Deposit for user
        usdc.approve(address(vault), 10_000e6);
        vault.deposit(user1, 10_000e6);

        uint256 balBefore = vault.getBalance(user1);

        // Approve vault to spend on market
        // The vault needs USDC to approve the market
        vault.buyFor(user1, address(market), true, 10e18);

        uint256 balAfter = vault.getBalance(user1);
        assertLt(balAfter, balBefore, "User balance should decrease after buy");
    }

    function testSellForUser() public {
        // Deposit and buy first
        usdc.approve(address(vault), 10_000e6);
        vault.deposit(user1, 10_000e6);

        vault.buyFor(user1, address(market), true, 10e18);
        uint256 balAfterBuy = vault.getBalance(user1);

        // Sell
        vault.sellFor(user1, address(market), true, 10e18);
        uint256 balAfterSell = vault.getBalance(user1);

        assertGt(balAfterSell, balAfterBuy, "User balance should increase after sell");
    }

    function testCreditUser() public {
        usdc.approve(address(vault), 500e6);
        vault.creditUser(user1, 500e6);
        assertEq(vault.getBalance(user1), 500e6);
    }
}
