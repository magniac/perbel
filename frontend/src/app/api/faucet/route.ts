import { createClient, createServiceClient } from "@/lib/supabase/server";
import { userIdToAddress } from "@/lib/contracts";
import { ethers } from "ethers";
import { NextResponse } from "next/server";

const FAUCET_AMOUNT = 1000; // 1,000 USDC
const FAUCET_AMOUNT_6 = BigInt(FAUCET_AMOUNT) * 1_000_000n; // 6 decimals

const USDC_ABI = [
  "function mint(address to, uint256 amount)",
  "function approve(address spender, uint256 amount) returns (bool)",
];

const VAULT_ABI = [
  "function creditUser(address user, uint256 amount)",
];

export const dynamic = "force-dynamic";

export async function POST() {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const service = createServiceClient();

  // Check rate limit (once per 24h)
  const { data: claim } = await service
    .from("faucet_claims")
    .select("last_claimed_at")
    .eq("user_id", user.id)
    .single();

  if (claim) {
    const lastClaim = new Date(claim.last_claimed_at);
    const hoursSince = (Date.now() - lastClaim.getTime()) / (1000 * 60 * 60);
    if (hoursSince < 24) {
      const hoursLeft = Math.ceil(24 - hoursSince);
      return NextResponse.json(
        { error: `Rate limited. Try again in ${hoursLeft}h.` },
        { status: 429 }
      );
    }
  }

  // Credit on-chain first — if this fails, don't credit off-chain either
  try {
    const provider = new ethers.JsonRpcProvider(process.env.BASE_SEPOLIA_RPC_URL);
    const signer = new ethers.Wallet(process.env.PLATFORM_WALLET_PRIVATE_KEY!, provider);
    const signerAddress = await signer.getAddress();

    const usdc = new ethers.Contract(process.env.USDC_CONTRACT_ADDRESS!, USDC_ABI, signer);
    const vault = new ethers.Contract(process.env.VAULT_CONTRACT_ADDRESS!, VAULT_ABI, signer);
    const vaultAddress = await vault.getAddress();
    const userAddress = userIdToAddress(user.id);

    // Step 1: Mint USDC to signer
    const nonce = await provider.getTransactionCount(signerAddress);
    const mintTx = await usdc.mint(signerAddress, FAUCET_AMOUNT_6, { nonce });
    await mintTx.wait();

    // Step 2: Approve vault
    const approveTx = await usdc.approve(vaultAddress, FAUCET_AMOUNT_6, { nonce: nonce + 1 });
    await approveTx.wait();

    // Step 3: Credit user on vault
    const creditTx = await vault.creditUser(userAddress, FAUCET_AMOUNT_6, { nonce: nonce + 2 });
    await creditTx.wait();

    console.log("[faucet] on-chain credit success for", userAddress);
  } catch (err) {
    const message = err instanceof Error ? err.message : "On-chain credit failed";
    console.error("[faucet] on-chain credit failed:", message);
    return NextResponse.json({ error: "Faucet failed: " + message }, { status: 500 });
  }

  // Credit user balance off-chain
  const { data: userData } = await service
    .from("users")
    .select("usdc_balance")
    .eq("id", user.id)
    .single();

  const currentBalance = userData?.usdc_balance ?? 0;
  await service
    .from("users")
    .update({ usdc_balance: currentBalance + FAUCET_AMOUNT })
    .eq("id", user.id);

  // Upsert faucet claim
  await service
    .from("faucet_claims")
    .upsert({ user_id: user.id, last_claimed_at: new Date().toISOString() });

  return NextResponse.json({ success: true, amount: FAUCET_AMOUNT });
}
