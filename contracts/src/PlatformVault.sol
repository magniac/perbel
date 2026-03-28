// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "lib/openzeppelin-contracts/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "lib/openzeppelin-contracts/contracts/token/ERC20/utils/SafeERC20.sol";
import {LSMRMarket} from "./LSMRMarket.sol";

/// @title PlatformVault — Custodial layer managing user USDC balances.
/// @notice The backend calls this on behalf of users; users never touch the chain.
contract PlatformVault {
    using SafeERC20 for IERC20;

    address public admin;
    address public usdcToken;

    mapping(address => uint256) public userBalance; // 6-decimal USDC

    event Deposited(address indexed user, uint256 amount);
    event Withdrawn(address indexed user, uint256 amount);
    event TradePlaced(address indexed user, address indexed market, bool isYes, uint256 shares, bool isBuy);

    modifier onlyAdmin() {
        require(msg.sender == admin, "PlatformVault: not admin");
        _;
    }

    constructor(address _usdcToken) {
        admin = msg.sender;
        usdcToken = _usdcToken;
    }

    /// @notice Deposit USDC for a user. Called by the platform backend.
    /// @dev Pulls USDC from msg.sender (the platform hot wallet).
    function deposit(address user, uint256 amount) external onlyAdmin {
        IERC20(usdcToken).safeTransferFrom(msg.sender, address(this), amount);
        userBalance[user] += amount;
        emit Deposited(user, amount);
    }

    /// @notice Withdraw USDC for a user. Sends to the admin (platform hot wallet).
    function withdraw(address user, uint256 amount) external onlyAdmin {
        require(userBalance[user] >= amount, "PlatformVault: insufficient balance");
        userBalance[user] -= amount;
        IERC20(usdcToken).safeTransfer(msg.sender, amount);
        emit Withdrawn(user, amount);
    }

    /// @notice Buy shares on a market on behalf of a user.
    function buyFor(address user, address market, bool isYes, uint256 shares) external onlyAdmin {
        uint256 balanceBefore = IERC20(usdcToken).balanceOf(address(this));

        // Approve generously — market will only take what it needs
        // Get a max estimate for the approval (pre-b-update cost, rounded up)
        uint256 est18;
        if (isYes) {
            est18 = LSMRMarket(market).getCost(shares, 0);
        } else {
            est18 = LSMRMarket(market).getCost(0, shares);
        }
        uint256 maxCost = (est18 + 1e12 - 1) / 1e12;
        require(userBalance[user] >= maxCost, "PlatformVault: insufficient balance");

        IERC20(usdcToken).approve(market, maxCost);
        LSMRMarket(market).buy(isYes, shares);

        // Measure actual cost from balance change
        uint256 balanceAfter = IERC20(usdcToken).balanceOf(address(this));
        uint256 actualCost = balanceBefore - balanceAfter;

        // Deduct only what was actually spent
        userBalance[user] -= actualCost;

        emit TradePlaced(user, market, isYes, shares, true);
    }

    /// @notice Sell shares on a market on behalf of a user.
    function sellFor(address user, address market, bool isYes, uint256 shares) external onlyAdmin {
        uint256 balanceBefore = IERC20(usdcToken).balanceOf(address(this));

        // The market will send USDC back to this contract
        // We need to call sell — but the market checks msg.sender for share ownership.
        // In this custodial model, the vault "owns" all shares on-chain.
        LSMRMarket(market).sell(isYes, shares);

        uint256 balanceAfter = IERC20(usdcToken).balanceOf(address(this));
        uint256 proceeds = balanceAfter - balanceBefore;

        // Credit user
        userBalance[user] += proceeds;

        emit TradePlaced(user, market, isYes, shares, false);
    }

    /// @notice Direct credit to a user (e.g. faucet). Admin only.
    function creditUser(address user, uint256 amount) external onlyAdmin {
        IERC20(usdcToken).safeTransferFrom(msg.sender, address(this), amount);
        userBalance[user] += amount;
        emit Deposited(user, amount);
    }

    /// @notice Get user balance.
    function getBalance(address user) external view returns (uint256) {
        return userBalance[user];
    }
}
