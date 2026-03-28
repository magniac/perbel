import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getFactoryContract } from "@/lib/contracts";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { question } = await request.json();

  if (!question || typeof question !== "string" || question.trim().length < 10) {
    return NextResponse.json(
      { error: "Question must be at least 10 characters" },
      { status: 400 }
    );
  }

  try {
    // Submit to blockchain
    const factory = getFactoryContract(true);
    const tx = await factory.proposeMarket(question.trim());
    const receipt = await tx.wait();

    // Parse proposal ID from MarketProposed event
    let proposalId = 0;
    for (const log of receipt.logs ?? []) {
      try {
        const parsed = factory.interface.parseLog({ topics: log.topics as string[], data: log.data });
        if (parsed?.name === "MarketProposed") {
          proposalId = Number(parsed.args[0]);
          break;
        }
      } catch {
        // Not a factory event, skip
      }
    }

    // Store in Supabase
    const service = createServiceClient();
    const { data: market, error: dbError } = await service
      .from("markets")
      .insert({
        question: question.trim(),
        status: "pending",
        proposal_id: Number(proposalId),
        proposed_by: user.id,
      })
      .select()
      .single();

    if (dbError) {
      return NextResponse.json({ error: dbError.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, market });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to propose market";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
