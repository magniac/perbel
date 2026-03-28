import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getMarketContract, priceToNumber } from "@/lib/contracts";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const service = createServiceClient();

  // Get user info
  const { data: userData } = await service
    .from("users")
    .select("usdc_balance")
    .eq("id", user.id)
    .single();

  // Get holdings with market info
  const { data: holdings } = await service
    .from("holdings")
    .select("*, markets(id, question, contract_address)")
    .eq("user_id", user.id);

  // Enrich with current prices and mark-to-market values
  const enrichedHoldings = await Promise.all(
    (holdings ?? []).map(async (h) => {
      const market = h.markets as { id: string; question: string; contract_address: string } | null;
      if (!market?.contract_address) {
        return { ...h, yes_price: 0.5, no_price: 0.5, value: 0 };
      }

      try {
        const contract = getMarketContract(market.contract_address);
        const [yesPrice, noPrice] = await contract.getPrice();
        const yp = priceToNumber(yesPrice);
        const np = priceToNumber(noPrice);
        const value = h.yes_shares * yp + h.no_shares * np;

        return {
          market_id: market.id,
          question: market.question,
          yes_shares: h.yes_shares,
          no_shares: h.no_shares,
          yes_price: yp,
          no_price: np,
          value,
        };
      } catch {
        return {
          market_id: market.id,
          question: market.question,
          yes_shares: h.yes_shares,
          no_shares: h.no_shares,
          yes_price: 0.5,
          no_price: 0.5,
          value: (h.yes_shares + h.no_shares) * 0.5,
        };
      }
    })
  );

  const totalValue = enrichedHoldings.reduce((sum, h) => sum + h.value, 0);

  return NextResponse.json({
    balance: userData?.usdc_balance ?? 0,
    holdings: enrichedHoldings,
    totalValue,
  });
}
