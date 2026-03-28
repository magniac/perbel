import { ethers } from "ethers";

// ABIs — minimal interfaces for the functions we call
const LSMR_MARKET_ABI = [
  "function sY() view returns (uint256)",
  "function sN() view returns (uint256)",
  "function b() view returns (uint256)",
  "function totalVolume() view returns (uint256)",
  "function getCost(uint256 qY, uint256 qN) view returns (uint256)",
  "function getPrice() view returns (uint256 yesPrice, uint256 noPrice)",
  "function buy(bool isYes, uint256 shares)",
  "function sell(bool isYes, uint256 shares)",
];

const MARKET_FACTORY_ABI = [
  "function proposeMarket(string question) returns (uint256)",
  "function approveMarket(uint256 proposalId)",
  "function rejectMarket(uint256 proposalId)",
  "function getMarkets() view returns (address[])",
  "function getProposal(uint256 proposalId) view returns (string question, address proposedBy, uint8 status, address marketAddress)",
  "function proposalCount() view returns (uint256)",
  "function treasuryBalance() view returns (uint256)",
  "function fundTreasury(uint256 amount)",
  "event MarketProposed(uint256 indexed proposalId, string question, address proposedBy)",
  "event MarketApproved(uint256 indexed proposalId, address marketAddress)",
];

const PLATFORM_VAULT_ABI = [
  "function deposit(address user, uint256 amount)",
  "function withdraw(address user, uint256 amount)",
  "function buyFor(address user, address market, bool isYes, uint256 shares)",
  "function sellFor(address user, address market, bool isYes, uint256 shares)",
  "function getBalance(address user) view returns (uint256)",
  "function creditUser(address user, uint256 amount)",
];

const MOCK_USDC_ABI = [
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function balanceOf(address account) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
];

let _provider: ethers.JsonRpcProvider | null = null;
let _signer: ethers.Wallet | null = null;

function getProvider() {
  if (!_provider) {
    _provider = new ethers.JsonRpcProvider(process.env.BASE_SEPOLIA_RPC_URL);
  }
  return _provider;
}

function getSigner() {
  if (!_signer) {
    _signer = new ethers.Wallet(process.env.PLATFORM_WALLET_PRIVATE_KEY!, getProvider());
  }
  return _signer;
}

export function getMarketContract(address: string, withSigner = false) {
  const providerOrSigner = withSigner ? getSigner() : getProvider();
  return new ethers.Contract(address, LSMR_MARKET_ABI, providerOrSigner);
}

export function getFactoryContract(withSigner = false) {
  const providerOrSigner = withSigner ? getSigner() : getProvider();
  return new ethers.Contract(
    process.env.FACTORY_CONTRACT_ADDRESS!,
    MARKET_FACTORY_ABI,
    providerOrSigner
  );
}

export function getVaultContract(withSigner = false) {
  const providerOrSigner = withSigner ? getSigner() : getProvider();
  return new ethers.Contract(
    process.env.VAULT_CONTRACT_ADDRESS!,
    PLATFORM_VAULT_ABI,
    providerOrSigner
  );
}

export function getUSDCContract(withSigner = false) {
  const providerOrSigner = withSigner ? getSigner() : getProvider();
  return new ethers.Contract(
    process.env.USDC_CONTRACT_ADDRESS!,
    MOCK_USDC_ABI,
    providerOrSigner
  );
}

// Derive a deterministic Ethereum address from a Supabase user UUID.
// Used as the on-chain identity in the custodial PlatformVault.
export function userIdToAddress(userId: string): string {
  const hash = ethers.keccak256(ethers.toUtf8Bytes(userId));
  return ethers.getAddress("0x" + hash.slice(26)); // last 20 bytes
}

// Convert 18-decimal price to a display number (0-1)
export function priceToNumber(price: bigint): number {
  return Number(price) / 1e18;
}

// Convert 6-decimal USDC to display number
export function usdcToNumber(amount: bigint): number {
  return Number(amount) / 1e6;
}

// Convert display USDC to 6-decimal bigint
export function numberToUsdc(amount: number): bigint {
  return BigInt(Math.round(amount * 1e6));
}

// Convert display shares to 18-decimal bigint
export function numberToShares(amount: number): bigint {
  return BigInt(Math.round(amount * 1e18));
}
