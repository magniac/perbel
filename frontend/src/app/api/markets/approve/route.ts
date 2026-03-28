import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getFactoryContract } from "@/lib/contracts";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    console.log("[approve] auth error:", authError?.message);
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Admin check
  console.log("[approve] user.id:", user.id, "ADMIN_USER_ID:", process.env.ADMIN_USER_ID);
  if (user.id !== process.env.ADMIN_USER_ID) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { marketId, action } = await request.json();

  if (!marketId || !["approve", "reject"].includes(action)) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const service = createServiceClient();

  const { data: market } = await service
    .from("markets")
    .select("*")
    .eq("id", marketId)
    .eq("status", "pending")
    .single();

  if (!market) {
    return NextResponse.json({ error: "Market not found or not pending" }, { status: 404 });
  }

  try {
    const factory = getFactoryContract(true);
    console.log("[approve] market.proposal_id:", market.proposal_id, "marketId:", marketId, "action:", action);

    if (action === "approve") {
      const tx = await factory.approveMarket(market.proposal_id);
      console.log("[approve] tx sent:", tx.hash);
      const receipt = await tx.wait();

      // Get the deployed market address from the factory
      const markets = await factory.getMarkets();
      const contractAddress = markets[markets.length - 1];

      await service
        .from("markets")
        .update({ status: "active", contract_address: contractAddress })
        .eq("id", marketId);

      // Insert initial price snapshot (50/50)
      await service.from("price_snapshots").insert({
        market_id: marketId,
        yes_price: 0.5,
        no_price: 0.5,
      });

      return NextResponse.json({
        success: true,
        action: "approved",
        contractAddress,
        txHash: receipt.hash,
      });
    } else {
      const tx = await factory.rejectMarket(market.proposal_id);
      await tx.wait();

      await service
        .from("markets")
        .update({ status: "paused" }) // Using 'paused' as rejection state
        .eq("id", marketId);

      return NextResponse.json({ success: true, action: "rejected" });
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Operation failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
