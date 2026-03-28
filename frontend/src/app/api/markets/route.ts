import { createServiceClient } from "@/lib/supabase/server";
import { getMarketContract, priceToNumber } from "@/lib/contracts";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const service = createServiceClient();

  const { data: markets, error } = await service
    .from("markets")
    .select("*")
    .eq("status", "active")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Enrich with on-chain price data
  const enriched = await Promise.all(
    (markets ?? []).map(async (m) => {
      try {
        if (!m.contract_address) return { ...m, yes_price: 0.5, no_price: 0.5 };
        const contract = getMarketContract(m.contract_address);
        const [yesPrice, noPrice] = await contract.getPrice();
        return {
          ...m,
          yes_price: priceToNumber(yesPrice),
          no_price: priceToNumber(noPrice),
        };
      } catch {
        return { ...m, yes_price: 0.5, no_price: 0.5 };
      }
    })
  );

  return NextResponse.json(enriched);
}
