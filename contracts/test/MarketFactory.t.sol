// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console} from "lib/forge-std/src/Test.sol";
import {MockUSDC} from "../src/MockUSDC.sol";
import {MarketFactory} from "../src/MarketFactory.sol";
import {LSMRMarket} from "../src/LSMRMarket.sol";

contract MarketFactoryTest is Test {
    MockUSDC usdc;
    MarketFactory factory;

    address admin = address(this);
    address user = address(0xCAFE);

    uint256 constant INITIAL_B = 100e18;

    function setUp() public {
        usdc = new MockUSDC();
        factory = new MarketFactory(address(usdc), INITIAL_B);

        // Fund treasury
        usdc.mint(admin, 100_000e6);
        usdc.approve(address(factory), 100_000e6);
        factory.fundTreasury(100_000e6);
    }

    function testProposeMarket() public {
        vm.prank(user);
        uint256 id = factory.proposeMarket("Is the earth flat?");
        assertEq(id, 0);

        (string memory q, address proposedBy, MarketFactory.ProposalStatus status,) = factory.getProposal(0);
        assertEq(q, "Is the earth flat?");
        assertEq(proposedBy, user);
        assertEq(uint256(status), uint256(MarketFactory.ProposalStatus.Pending));
    }

    function testApproveMarketDeploysContract() public {
        factory.proposeMarket("Test question");
        factory.approveMarket(0);

        address[] memory markets = factory.getMarkets();
        assertEq(markets.length, 1);
        assertTrue(markets[0] != address(0));

        (, , MarketFactory.ProposalStatus status, address marketAddr) = factory.getProposal(0);
        assertEq(uint256(status), uint256(MarketFactory.ProposalStatus.Active));
        assertEq(marketAddr, markets[0]);
    }

    function testRejectMarket() public {
        factory.proposeMarket("Bad question");
        factory.rejectMarket(0);

        (, , MarketFactory.ProposalStatus status,) = factory.getProposal(0);
        assertEq(uint256(status), uint256(MarketFactory.ProposalStatus.Rejected));
    }

    function testOnlyAdminCanApprove() public {
        factory.proposeMarket("Test");
        vm.prank(user);
        vm.expectRevert("MarketFactory: not admin");
        factory.approveMarket(0);
    }

    function testOnlyAdminCanReject() public {
        factory.proposeMarket("Test");
        vm.prank(user);
        vm.expectRevert("MarketFactory: not admin");
        factory.rejectMarket(0);
    }

    function testCannotApproveNonPending() public {
        factory.proposeMarket("Test");
        factory.approveMarket(0);

        vm.expectRevert("MarketFactory: not pending");
        factory.approveMarket(0);
    }

    function testInitialSubsidyDeposited() public {
        uint256 treasuryBefore = factory.treasuryBalance();

        factory.proposeMarket("Test");
        factory.approveMarket(0);

        uint256 treasuryAfter = factory.treasuryBalance();

        // Subsidy = b * ln(2) ≈ 100 * 0.6931 ≈ 69.31 USDC
        uint256 subsidySpent = treasuryBefore - treasuryAfter;
        assertApproxEqAbs(subsidySpent, 69_310000, 10000, "Subsidy should be ~69.31 USDC");
    }

    function testMultipleMarkets() public {
        factory.proposeMarket("Q1");
        factory.proposeMarket("Q2");
        factory.proposeMarket("Q3");

        factory.approveMarket(0);
        factory.approveMarket(1);
        factory.rejectMarket(2);

        assertEq(factory.getMarketCount(), 2);
    }

    function testDynamicBThreshold() public {
        factory.proposeMarket("High volume market");
        factory.approveMarket(0);

        address[] memory markets = factory.getMarkets();
        LSMRMarket market = LSMRMarket(markets[0]);

        // Fund a trader generously
        address trader = address(0xBEEF);
        usdc.mint(trader, 10_000_000e6);
        vm.prank(trader);
        usdc.approve(address(market), type(uint256).max);

        uint256 bBefore = market.b();

        // Make many trades to push volume past $1,000
        // Each buy of moderate shares costs a moderate amount
        for (uint256 i = 0; i < 20; i++) {
            vm.prank(trader);
            market.buy(true, 50e18);
            vm.prank(trader);
            market.buy(false, 50e18);
        }

        uint256 volume = market.totalVolume();
        if (volume >= 1_000e6) {
            // b should have doubled
            assertEq(market.b(), bBefore * 2, "b should double at $1k threshold");
        }
    }
}
