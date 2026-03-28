import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getMarketContract, getVaultContract, priceToNumber, userIdToAddress, usdcToNumber } from "@/lib/contracts";
import { NextResponse } from "next/server";
import { ethers } from "ethers";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const supabase = createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const { marketId, side, shares, action = "buy" } = body;

  if (!marketId || !side || !shares) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  if (!["yes", "no"].includes(side)) {
    return NextResponse.json({ error: "Side must be 'yes' or 'no'" }, { status: 400 });
  }

  if (!["buy", "sell"].includes(action)) {
    return NextResponse.json({ error: "Action must be 'buy' or 'sell'" }, { status: 400 });
  }

  const service = createServiceClient();

  // Get market info
  const { data: market } = await service
    .from("markets")
    .select("*")
    .eq("id", marketId)
    .eq("status", "active")
    .single();

  if (!market?.contract_address) {
    return NextResponse.json({ error: "Market not found or not active" }, { status: 404 });
  }

  const marketContract = getMarketContract(market.contract_address);
  const vault = getVaultContract(true);
  const isYes = side === "yes";
  const shares18 = ethers.parseUnits(String(shares), 18);
  const userAddress = userIdToAddress(user.id);

  try {
    if (action === "buy") {
      // Check user has enough balance (use estimate for pre-check)
      const { data: userData } = await service
        .from("users")
        .select("usdc_balance")
        .eq("id", user.id)
        .single();

      if (!userData || userData.usdc_balance <= 0) {
        return NextResponse.json({ error: "Insufficient balance" }, { status: 400 });
      }

      // Read on-chain vault balance before trade
      const balanceBefore: bigint = await vault.getBalance(userAddress);

      // Execute trade via vault
      const tx = await vault.buyFor(userAddress, market.contract_address, isYes, shares18);
      const receipt = await tx.wait();

      // Read on-chain vault balance after trade to get actual cost
      const balanceAfter: bigint = await vault.getBalance(userAddress);
      const actualCost6 = balanceBefore - balanceAfter;
      const usdcAmount = Number(actualCost6) / 1e6;

      // Deduct actual cost from off-chain balance
      await service
        .from("users")
        .update({ usdc_balance: userData.usdc_balance - usdcAmount })
        .eq("id", user.id);

      // Record trade
      await service.from("trades").insert({
        market_id: marketId,
        user_id: user.id,
        side,
        action: "buy",
        shares,
        usdc_amount: usdcAmount,
        tx_hash: receipt.hash,
      });

      // Update holdings
      const { data: holding } = await service
        .from("holdings")
        .select("*")
        .eq("user_id", user.id)
        .eq("market_id", marketId)
        .single();

      if (holding) {
        const update = isYes
          ? { yes_shares: holding.yes_shares + shares }
          : { no_shares: holding.no_shares + shares };
        await service
          .from("holdings")
          .update(update)
          .eq("user_id", user.id)
          .eq("market_id", marketId);
      } else {
        await service.from("holdings").insert({
          user_id: user.id,
          market_id: marketId,
          yes_shares: isYes ? shares : 0,
          no_shares: isYes ? 0 : shares,
        });
      }

      // Price snapshot
      const [yesPrice, noPrice] = await marketContract.getPrice();
      await service.from("price_snapshots").insert({
        market_id: marketId,
        yes_price: priceToNumber(yesPrice),
        no_price: priceToNumber(noPrice),
      });

      return NextResponse.json({
        success: true,
        action: "buy",
        side,
        shares,
        cost: usdcAmount,
        txHash: receipt.hash,
      });
    } else {
      // SELL
      const { data: holding } = await service
        .from("holdings")
        .select("*")
        .eq("user_id", user.id)
        .eq("market_id", marketId)
        .single();

      const currentShares = isYes
        ? (holding?.yes_shares ?? 0)
        : (holding?.no_shares ?? 0);

      if (currentShares < shares) {
        return NextResponse.json({ error: "Insufficient shares" }, { status: 400 });
      }

      // Read on-chain vault balance before trade
      const balanceBefore: bigint = await vault.getBalance(userAddress);

      // Execute sell via vault
      const tx = await vault.sellFor(userAddress, market.contract_address, isYes, shares18);
      const receipt = await tx.wait();

      // Read on-chain vault balance after trade to get actual proceeds
      const balanceAfter: bigint = await vault.getBalance(userAddress);
      const actualProceeds6 = balanceAfter - balanceBefore;
      const proceedsUSDC = Number(actualProceeds6) / 1e6;

      // Update user balance
      const { data: userData } = await service
        .from("users")
        .select("usdc_balance")
        .eq("id", user.id)
        .single();

      await service
        .from("users")
        .update({ usdc_balance: (userData?.usdc_balance ?? 0) + proceedsUSDC })
        .eq("id", user.id);

      // Record trade
      await service.from("trades").insert({
        market_id: marketId,
        user_id: user.id,
        side,
        action: "sell",
        shares,
        usdc_amount: proceedsUSDC,
        tx_hash: receipt.hash,
      });

      // Update holdings
      const update = isYes
        ? { yes_shares: currentShares - shares }
        : { no_shares: currentShares - shares };
      await service
        .from("holdings")
        .update(update)
        .eq("user_id", user.id)
        .eq("market_id", marketId);

      // Price snapshot
      const [yesPrice, noPrice] = await marketContract.getPrice();
      await service.from("price_snapshots").insert({
        market_id: marketId,
        yes_price: priceToNumber(yesPrice),
        no_price: priceToNumber(noPrice),
      });

      return NextResponse.json({
        success: true,
        action: "sell",
        side,
        shares,
        proceeds: proceedsUSDC,
        txHash: receipt.hash,
      });
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Transaction failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
