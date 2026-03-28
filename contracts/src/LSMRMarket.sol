// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "lib/openzeppelin-contracts/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "lib/openzeppelin-contracts/contracts/token/ERC20/utils/SafeERC20.sol";
import {PRBMath} from "./lib/PRBMath.sol";

/// @title LSMRMarket — One perpetual prediction market using the LMSR cost function.
/// @notice Deployed by MarketFactory. Prices float between 0 and 1 forever.
contract LSMRMarket {
    using SafeERC20 for IERC20;

    // --- State ---
    uint256 public sY; // Outstanding YES shares (18 decimals)
    uint256 public sN; // Outstanding NO shares (18 decimals)
    uint256 public b;  // Liquidity parameter (18 decimals)
    uint256 public totalVolume; // Cumulative USDC traded (6 decimals)
    address public usdcToken;
    address public factory;

    uint8 internal constant USDC_DECIMALS = 6;
    uint256 internal constant SCALE_18 = 1e18;
    uint256 internal constant SCALE_6 = 1e6;

    // Dynamic-b thresholds in USDC (6 decimals)
    uint256[6] public bThresholds;
    uint8 public currentThresholdIndex;

    // --- Events ---
    event SharesBought(address indexed buyer, bool isYes, uint256 shares, uint256 cost);
    event SharesSold(address indexed seller, bool isYes, uint256 shares, uint256 proceeds);
    event LiquidityUpdated(uint256 newB, uint256 subsidyAdded);

    constructor(
        address _usdcToken,
        address _factory,
        uint256 _initialB
    ) {
        usdcToken = _usdcToken;
        factory = _factory;
        b = _initialB;
        sY = 0;
        sN = 0;
        currentThresholdIndex = 0;

        bThresholds[0] = 500 * SCALE_6;       // $500
        bThresholds[1] = 2_500 * SCALE_6;     // $2,500
        bThresholds[2] = 10_000 * SCALE_6;    // $10,000
        bThresholds[3] = 50_000 * SCALE_6;    // $50,000
        bThresholds[4] = 250_000 * SCALE_6;   // $250,000
        bThresholds[5] = 1_000_000 * SCALE_6; // $1,000,000
    }

    // --- Core LMSR ---

    /// @notice Computes LMSR cost function: C(s) = b * ln(exp(sY/b) + exp(sN/b))
    /// @dev All inputs and output in 18-decimal fixed point.
    function _costFunction(uint256 _sY, uint256 _sN) internal view returns (uint256) {
        // sY/b and sN/b (18-decimal)
        int256 ratioY = int256((_sY * SCALE_18) / b);
        int256 ratioN = int256((_sN * SCALE_18) / b);

        // exp(sY/b) and exp(sN/b)
        int256 expY = PRBMath.exp(ratioY);
        int256 expN = PRBMath.exp(ratioN);

        // ln(expY + expN)
        int256 sum = expY + expN;
        int256 logSum = PRBMath.ln(sum);

        // b * ln(sum) — result in 18 decimals
        return (b * uint256(logSum)) / SCALE_18;
    }

    /// @notice Compute cost delta for buying qY YES shares and qN NO shares.
    /// @param qY Additional YES shares (18 decimals)
    /// @param qN Additional NO shares (18 decimals)
    /// @return cost in 18-decimal fixed point
    function getCost(uint256 qY, uint256 qN) public view returns (uint256) {
        uint256 costAfter = _costFunction(sY + qY, sN + qN);
        uint256 costBefore = _costFunction(sY, sN);
        if (costAfter <= costBefore) return 0;
        return costAfter - costBefore;
    }

    /// @notice Current marginal prices for YES and NO.
    /// @return yesPrice 18-decimal fraction in (0, 1)
    /// @return noPrice  18-decimal fraction in (0, 1)
    function getPrice() public view returns (uint256 yesPrice, uint256 noPrice) {
        int256 ratioY = int256((sY * SCALE_18) / b);
        int256 ratioN = int256((sN * SCALE_18) / b);

        int256 expY = PRBMath.exp(ratioY);
        int256 expN = PRBMath.exp(ratioN);

        int256 sum = expY + expN;
        yesPrice = uint256((expY * int256(SCALE_18)) / sum);
        noPrice = uint256((expN * int256(SCALE_18)) / sum);
    }

    // --- Trading ---

    /// @notice Buy `shares` of YES or NO tokens.
    /// @param isYes true for YES shares, false for NO shares
    /// @param shares Number of shares to buy (18 decimals)
    function buy(bool isYes, uint256 shares) external {
        require(shares > 0, "LSMRMarket: zero shares");

        // Update b before cost calculation so the trade that crosses
        // a threshold uses the new b for both entry and exit
        _maybeUpdateB();

        uint256 cost18;
        if (isYes) {
            cost18 = getCost(shares, 0);
        } else {
            cost18 = getCost(0, shares);
        }

        // Convert 18-decimal cost to 6-decimal USDC (round up)
        uint256 costUSDC = _to6(cost18);
        require(costUSDC > 0, "LSMRMarket: cost too small");

        // Transfer USDC from caller
        IERC20(usdcToken).safeTransferFrom(msg.sender, address(this), costUSDC);

        // Update state
        if (isYes) {
            sY += shares;
        } else {
            sN += shares;
        }
        totalVolume += costUSDC;

        emit SharesBought(msg.sender, isYes, shares, costUSDC);
    }

    /// @notice Sell `shares` of YES or NO tokens.
    /// @param isYes true for YES shares, false for NO shares
    /// @param shares Number of shares to sell (18 decimals)
    function sell(bool isYes, uint256 shares) external {
        require(shares > 0, "LSMRMarket: zero shares");

        if (isYes) {
            require(sY >= shares, "LSMRMarket: insufficient YES shares");
        } else {
            require(sN >= shares, "LSMRMarket: insufficient NO shares");
        }

        // Proceeds = C(current) - C(after removal) — what the LMSR gives back
        uint256 costBefore = _costFunction(sY, sN);
        uint256 costAfter;
        if (isYes) {
            costAfter = _costFunction(sY - shares, sN);
        } else {
            costAfter = _costFunction(sY, sN - shares);
        }

        uint256 proceeds18 = costBefore > costAfter ? costBefore - costAfter : 0;
        uint256 proceedsUSDC = _to6Floor(proceeds18);

        // Update state
        if (isYes) {
            sY -= shares;
        } else {
            sN -= shares;
        }
        totalVolume += proceedsUSDC;

        // Transfer USDC to caller
        if (proceedsUSDC > 0) {
            IERC20(usdcToken).safeTransfer(msg.sender, proceedsUSDC);
        }

        emit SharesSold(msg.sender, isYes, shares, proceedsUSDC);
    }

    // --- Dynamic b ---

    function _maybeUpdateB() internal {
        if (currentThresholdIndex >= 6) return;

        if (totalVolume >= bThresholds[currentThresholdIndex]) {
            uint256 oldB = b;
            uint256 newB = b * 2;

            // Additional subsidy needed: (newB - oldB) * ln(2) in 18 decimals
            uint256 ln2 = uint256(PRBMath.LN_2); // 0.693... * 1e18
            uint256 additionalSubsidy18 = ((newB - oldB) * ln2) / SCALE_18;
            uint256 additionalSubsidyUSDC = _to6(additionalSubsidy18);

            // Pull subsidy from factory treasury
            IERC20(usdcToken).safeTransferFrom(factory, address(this), additionalSubsidyUSDC);

            b = newB;
            currentThresholdIndex++;

            emit LiquidityUpdated(newB, additionalSubsidyUSDC);
        }
    }

    // --- Decimal conversion ---

    /// @dev 18-decimal → 6-decimal, rounding up
    function _to6(uint256 amount18) internal pure returns (uint256) {
        return (amount18 + 1e12 - 1) / 1e12;
    }

    /// @dev 18-decimal → 6-decimal, rounding down (for proceeds)
    function _to6Floor(uint256 amount18) internal pure returns (uint256) {
        return amount18 / 1e12;
    }
}
