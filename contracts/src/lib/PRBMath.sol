// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title PRBMath — Fixed-point 18-decimal math for exp and ln.
/// @notice Adapted from PRBMathSD59x18. All values use 18 decimals (1e18 = 1.0).
library PRBMath {
    int256 internal constant SCALE = 1e18;
    int256 internal constant HALF_SCALE = 5e17;
    int256 internal constant LOG2_E = 1_442695040888963407; // log2(e) * 1e18
    int256 internal constant LN_2 = 693147180559945309; // ln(2) * 1e18

    /// @notice Calculates the natural logarithm of x (18-decimal fixed point).
    /// @dev Requires x > 0. Uses log2 then converts: ln(x) = log2(x) / log2(e).
    function ln(int256 x) internal pure returns (int256 result) {
        require(x > 0, "PRBMath: ln of non-positive");
        // Compute log2(x) in 18-decimal fixed point using binary decomposition.
        result = log2(x);
        // ln(x) = log2(x) * ln(2)
        result = (result * LN_2) / SCALE;
    }

    /// @notice Calculates log2 of x in 18-decimal fixed point.
    function log2(int256 x) internal pure returns (int256 result) {
        require(x > 0, "PRBMath: log2 of non-positive");

        // Integer part: count how many times we can divide by 2 above SCALE
        int256 n = 0;
        int256 xInt = x;
        if (xInt >= SCALE) {
            // Find the integer part
            while (xInt >= 2 * SCALE) {
                xInt >>= 1;
                n++;
            }
        } else {
            // x < 1.0, n is negative
            while (xInt < SCALE) {
                xInt <<= 1;
                n--;
            }
        }
        result = n * SCALE;

        // Fractional part: binary search with squaring
        int256 y = xInt; // y is in [SCALE, 2*SCALE)
        int256 delta = HALF_SCALE;
        for (uint256 i = 0; i < 64; i++) {
            y = (y * y) / SCALE;
            if (y >= 2 * SCALE) {
                result += delta;
                y >>= 1;
            }
            delta >>= 1;
        }
    }

    /// @notice Calculates e^x for 18-decimal fixed-point x.
    /// @dev Uses the identity e^x = 2^(x * log2(e)) and exp2.
    function exp(int256 x) internal pure returns (int256) {
        if (x == 0) return SCALE;
        // Clamp to avoid overflow
        require(x < 135 * SCALE, "PRBMath: exp overflow");
        require(x > -42 * SCALE, "PRBMath: exp underflow");

        // x * log2(e)
        int256 x2 = (x * LOG2_E) / SCALE;
        return exp2(x2);
    }

    /// @notice Calculates 2^x for 18-decimal fixed-point x.
    function exp2(int256 x) internal pure returns (int256 result) {
        if (x == 0) return SCALE;

        // Separate integer and fractional parts
        int256 intPart;
        int256 fracPart;
        if (x >= 0) {
            intPart = x / SCALE;
            fracPart = x - intPart * SCALE;
        } else {
            // For negative x, floor division
            intPart = (x - SCALE + 1) / SCALE;
            fracPart = x - intPart * SCALE;
        }

        // 2^intPart as a shift
        // fracPart is in [0, SCALE)
        // Compute 2^frac using a Taylor series around 0: 2^f = e^(f*ln2)
        // Use a minimax polynomial for 2^f where f in [0,1)
        // 2^f ≈ 1 + f*ln2 + (f*ln2)^2/2! + ... (6 terms for good precision)
        int256 fln2 = (fracPart * LN_2) / SCALE;
        int256 term = SCALE; // 1.0
        result = SCALE;

        for (uint256 i = 1; i <= 12; i++) {
            term = (term * fln2) / (int256(i) * SCALE);
            result += term;
            if (term == 0) break;
        }

        // Apply integer part
        if (intPart >= 0) {
            result <<= uint256(intPart);
        } else {
            result >>= uint256(-intPart);
        }
    }

    /// @notice Unsigned version of exp for convenience.
    function expUint(uint256 x) internal pure returns (uint256) {
        return uint256(exp(int256(x)));
    }

    /// @notice Unsigned version of ln for convenience.
    function lnUint(uint256 x) internal pure returns (uint256) {
        int256 result = ln(int256(x));
        require(result >= 0, "PRBMath: ln result negative");
        return uint256(result);
    }
}
