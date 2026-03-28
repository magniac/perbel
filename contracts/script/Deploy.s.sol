// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "lib/forge-std/src/Script.sol";
import {MockUSDC} from "../src/MockUSDC.sol";
import {PlatformVault} from "../src/PlatformVault.sol";
import {MarketFactory} from "../src/MarketFactory.sol";

/// @notice Deploys MockUSDC, PlatformVault, and MarketFactory to Base Sepolia.
contract Deploy is Script {
    uint256 constant INITIAL_B = 1_000e18; // 1,000 as liquidity parameter
    uint256 constant TREASURY_FUND = 10_000e6; // 10,000 USDC initial treasury

    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PLATFORM_WALLET_PRIVATE_KEY");
        address deployer = vm.addr(deployerPrivateKey);
        vm.startBroadcast(deployerPrivateKey);

        // 1. Deploy MockUSDC
        MockUSDC usdc = new MockUSDC();
        console.log("MockUSDC deployed at:", address(usdc));

        // 2. Deploy PlatformVault
        PlatformVault vault = new PlatformVault(address(usdc));
        console.log("PlatformVault deployed at:", address(vault));

        // 3. Deploy MarketFactory
        MarketFactory factory = new MarketFactory(address(usdc), INITIAL_B);
        console.log("MarketFactory deployed at:", address(factory));

        // 4. Mint USDC to deployer and fund factory treasury
        usdc.mint(deployer, TREASURY_FUND);
        usdc.approve(address(factory), TREASURY_FUND);
        factory.fundTreasury(TREASURY_FUND);
        console.log("Factory treasury funded with", TREASURY_FUND / 1e6, "USDC");

        vm.stopBroadcast();

        // Output addresses for .env
        console.log("");
        console.log("=== Add to .env ===");
        console.log("USDC_CONTRACT_ADDRESS=", address(usdc));
        console.log("VAULT_CONTRACT_ADDRESS=", address(vault));
        console.log("FACTORY_CONTRACT_ADDRESS=", address(factory));
    }
}
