import { createServiceClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const { searchParams } = new URL(request.url);
  const interval = searchParams.get("interval") || "1h";

  const intervalMap: Record<string, string> = {
    "1h": "1 hour",
    "4h": "4 hours",
    "1d": "1 day",
  };

  const pgInterval = intervalMap[interval] || "1 hour";
  const service = createServiceClient();

  // Use date_trunc to bucket into OHLC candles
  const { data, error } = await service.rpc("get_ohlc_candles", {
    p_market_id: params.id,
    p_interval: pgInterval,
  });

  // Fallback: if RPC doesn't exist, fetch raw snapshots
  if (error) {
    const { data: snapshots } = await service
      .from("price_snapshots")
      .select("yes_price, no_price, recorded_at")
      .eq("market_id", params.id)
      .order("recorded_at", { ascending: true })
      .limit(500);

    return NextResponse.json(snapshots ?? []);
  }

  return NextResponse.json(data);
}
