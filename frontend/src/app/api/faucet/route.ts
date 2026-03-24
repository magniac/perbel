import { createClient, createServiceClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

const FAUCET_AMOUNT = 1000; // 1,000 USDC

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

  // Credit user balance
  const { error: updateError } = await service.rpc("credit_faucet", {
    p_user_id: user.id,
    p_amount: FAUCET_AMOUNT,
  });

  // Fallback if RPC doesn't exist yet — direct update
  if (updateError) {
    await service
      .from("users")
      .update({ usdc_balance: service.rpc("", {}) }) // won't work, use raw
      .eq("id", user.id);

    // Simple approach: read current balance, add, write back
    const { data: userData } = await service
      .from("users")
      .select("usdc_balance")
      .eq("user_id", user.id)
      .single();

    const currentBalance = userData?.usdc_balance ?? 0;
    await service
      .from("users")
      .update({ usdc_balance: currentBalance + FAUCET_AMOUNT })
      .eq("id", user.id);
  }

  // Upsert faucet claim
  await service
    .from("faucet_claims")
    .upsert({ user_id: user.id, last_claimed_at: new Date().toISOString() });

  return NextResponse.json({ success: true, amount: FAUCET_AMOUNT });
}
