import { createServiceClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  const service = createServiceClient();

  const { data: snapshots, error } = await service
    .from("price_snapshots")
    .select("yes_price, no_price, recorded_at")
    .eq("market_id", params.id)
    .order("recorded_at", { ascending: true })
    .limit(500);

  if (error) {
    console.error("[price-history] error:", error.message);
  }

  return NextResponse.json(snapshots ?? []);
}
