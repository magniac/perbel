// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "lib/openzeppelin-contracts/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "lib/openzeppelin-contracts/contracts/token/ERC20/utils/SafeERC20.sol";
import {LSMRMarket} from "./LSMRMarket.sol";
import {PRBMath} from "./lib/PRBMath.sol";

/// @title MarketFactory — Deploys and manages perpetual prediction markets.
contract MarketFactory {
    using SafeERC20 for IERC20;

    // --- Types ---
    enum ProposalStatus { Pending, Active, Rejected }

    struct Proposal {
        uint256 id;
        string question;
        address proposedBy;
        ProposalStatus status;
        address marketAddress; // set on approval
    }

    // --- State ---
    address public admin;
    address public usdcToken;
    uint256 public initialB; // 18 decimals
    uint256 public proposalCount;

    mapping(uint256 => Proposal) public proposals;
    address[] public activeMarkets;

    // --- Events ---
    event MarketProposed(uint256 indexed proposalId, string question, address proposedBy);
    event MarketApproved(uint256 indexed proposalId, address marketAddress);
    event MarketRejected(uint256 indexed proposalId);
    event TreasuryLow(uint256 balance, uint256 requiredMinimum);

    modifier onlyAdmin() {
        require(msg.sender == admin, "MarketFactory: not admin");
        _;
    }

    constructor(address _usdcToken, uint256 _initialB) {
        admin = msg.sender;
        usdcToken = _usdcToken;
        initialB = _initialB;
    }

    /// @notice Propose a new market. Anyone can call.
    function proposeMarket(string calldata question) external returns (uint256) {
        uint256 id = proposalCount++;
        proposals[id] = Proposal({
            id: id,
            question: question,
            proposedBy: msg.sender,
            status: ProposalStatus.Pending,
            marketAddress: address(0)
        });
        emit MarketProposed(id, question, msg.sender);
        return id;
    }

    /// @notice Admin approves a proposal, deploying an LSMRMarket and funding it.
    function approveMarket(uint256 proposalId) external onlyAdmin {
        Proposal storage p = proposals[proposalId];
        require(p.status == ProposalStatus.Pending, "MarketFactory: not pending");

        // Deploy new market
        LSMRMarket market = new LSMRMarket(usdcToken, address(this), initialB);

        // Compute initial subsidy: b * ln(2)
        uint256 ln2 = uint256(PRBMath.LN_2);
        uint256 subsidy18 = (initialB * ln2) / 1e18;
        uint256 subsidyUSDC = (subsidy18 + 1e12 - 1) / 1e12; // round up to 6 decimals

        // Transfer subsidy from this contract (treasury) to the market
        IERC20(usdcToken).safeTransfer(address(market), subsidyUSDC);

        // Approve the market to pull from treasury for future b-doublings
        IERC20(usdcToken).approve(address(market), type(uint256).max);

        p.status = ProposalStatus.Active;
        p.marketAddress = address(market);
        activeMarkets.push(address(market));

        emit MarketApproved(proposalId, address(market));

        // Check if treasury is getting low
        _checkTreasuryHealth();
    }

    /// @notice Admin rejects a proposal.
    function rejectMarket(uint256 proposalId) external onlyAdmin {
        Proposal storage p = proposals[proposalId];
        require(p.status == ProposalStatus.Pending, "MarketFactory: not pending");
        p.status = ProposalStatus.Rejected;
        emit MarketRejected(proposalId);
    }

    /// @notice Returns all active market addresses.
    function getMarkets() external view returns (address[] memory) {
        return activeMarkets;
    }

    /// @notice Returns proposal details.
    function getProposal(uint256 proposalId) external view returns (
        string memory question,
        address proposedBy,
        ProposalStatus status,
        address marketAddress
    ) {
        Proposal storage p = proposals[proposalId];
        return (p.question, p.proposedBy, p.status, p.marketAddress);
    }

    /// @notice Get the number of active markets.
    function getMarketCount() external view returns (uint256) {
        return activeMarkets.length;
    }

    /// @notice Fund the treasury with USDC.
    function fundTreasury(uint256 amount) external {
        IERC20(usdcToken).safeTransferFrom(msg.sender, address(this), amount);
    }

    /// @notice Get treasury USDC balance.
    function treasuryBalance() external view returns (uint256) {
        return IERC20(usdcToken).balanceOf(address(this));
    }

    function _checkTreasuryHealth() internal {
        uint256 balance = IERC20(usdcToken).balanceOf(address(this));
        // Minimum: 2x the next subsidy (which is current initialB * ln2, doubled for safety)
        uint256 ln2 = uint256(PRBMath.LN_2);
        uint256 nextSubsidy18 = (initialB * ln2) / 1e18;
        uint256 minRequired = ((nextSubsidy18 * 2) + 1e12 - 1) / 1e12;

        if (balance < minRequired) {
            emit TreasuryLow(balance, minRequired);
        }
    }
}
