"use client";

import { useState } from "react";

interface TradeWidgetProps {
  marketId: string;
  yesPrice: number;
  noPrice: number;
  onTradeComplete?: () => void;
}

export function TradeWidget({ marketId, yesPrice, noPrice, onTradeComplete }: TradeWidgetProps) {
  const [action, setAction] = useState<"buy" | "sell">("buy");
  const [side, setSide] = useState<"yes" | "no">("yes");
  const [shares, setShares] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [confirming, setConfirming] = useState(false);

  const sharesNum = parseFloat(shares) || 0;
  const currentPrice = side === "yes" ? yesPrice : noPrice;
  const estimatedCost = sharesNum * currentPrice;

  const handleSubmit = async () => {
    if (!confirming) {
      setConfirming(true);
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const res = await fetch("/api/trade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marketId, side, shares: sharesNum, action }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Trade failed");
      }

      setSuccess(
        action === "buy"
          ? `Bought ${sharesNum} ${side.toUpperCase()} shares for $${data.cost?.toFixed(2)}`
          : `Sold ${sharesNum} ${side.toUpperCase()} shares for $${data.proceeds?.toFixed(2)}`
      );
      setShares("");
      setConfirming(false);
      onTradeComplete?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Trade failed");
      setConfirming(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-5">
      <h3 className="text-sm font-semibold text-gray-400 mb-4">Trade</h3>

      {/* Action toggle */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => { setAction("buy"); setConfirming(false); }}
          className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${
            action === "buy"
              ? "bg-green-600 text-white"
              : "bg-gray-800 text-gray-400 hover:text-white"
          }`}
        >
          Buy
        </button>
        <button
          onClick={() => { setAction("sell"); setConfirming(false); }}
          className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${
            action === "sell"
              ? "bg-red-600 text-white"
              : "bg-gray-800 text-gray-400 hover:text-white"
          }`}
        >
          Sell
        </button>
      </div>

      {/* Side toggle */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => { setSide("yes"); setConfirming(false); }}
          className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${
            side === "yes"
              ? "bg-blue-600 text-white"
              : "bg-gray-800 text-gray-400 hover:text-white"
          }`}
        >
          YES ({Math.round(yesPrice * 100)}&cent;)
        </button>
        <button
          onClick={() => { setSide("no"); setConfirming(false); }}
          className={`flex-1 py-2 rounded-md text-sm font-medium transition-colors ${
            side === "no"
              ? "bg-blue-600 text-white"
              : "bg-gray-800 text-gray-400 hover:text-white"
          }`}
        >
          NO ({Math.round(noPrice * 100)}&cent;)
        </button>
      </div>

      {/* Shares input */}
      <div className="mb-4">
        <label className="text-xs text-gray-500 mb-1 block">Shares</label>
        <input
          type="number"
          min="0"
          step="1"
          value={shares}
          onChange={(e) => { setShares(e.target.value); setConfirming(false); }}
          placeholder="0"
          className="w-full bg-gray-800 border border-gray-700 rounded-md px-3 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-blue-500"
        />
      </div>

      {/* Cost estimate */}
      {sharesNum > 0 && (
        <div className="bg-gray-800/50 rounded-md p-3 mb-4 space-y-1 text-sm">
          <div className="flex justify-between">
            <span className="text-gray-400">Est. {action === "buy" ? "cost" : "proceeds"}</span>
            <span className="text-white">${estimatedCost.toFixed(2)} USDC</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400">Avg price/share</span>
            <span className="text-white">{(currentPrice * 100).toFixed(1)}&cent;</span>
          </div>
          <div className="flex justify-between">
            <span className="text-gray-400">Price impact</span>
            <span className="text-yellow-400">~{(sharesNum * 0.1).toFixed(1)}%</span>
          </div>
        </div>
      )}

      {error && (
        <p className="text-red-400 text-sm mb-3">{error}</p>
      )}
      {success && (
        <p className="text-green-400 text-sm mb-3">{success}</p>
      )}

      <button
        onClick={handleSubmit}
        disabled={loading || sharesNum <= 0}
        className={`w-full py-2.5 rounded-md text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
          confirming
            ? "bg-yellow-600 hover:bg-yellow-500 text-white"
            : action === "buy"
            ? "bg-green-600 hover:bg-green-500 text-white"
            : "bg-red-600 hover:bg-red-500 text-white"
        }`}
      >
        {loading
          ? "Processing..."
          : confirming
          ? "Confirm trade"
          : `${action === "buy" ? "Buy" : "Sell"} ${side.toUpperCase()}`}
      </button>
    </div>
  );
}
