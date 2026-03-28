import { createServiceClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const service = createServiceClient();

  const { data: trades, error } = await service
    .from("trades")
    .select("id, side, action, shares, usdc_amount, created_at")
    .eq("market_id", params.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (error) {
    console.error("[trades] error:", error.message);
  }

  return NextResponse.json(trades ?? []);
}
