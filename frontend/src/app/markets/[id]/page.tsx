"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import { TradeWidget } from "@/components/TradeWidget";
import { PriceChart } from "@/components/PriceChart";

interface Market {
  id: string;
  question: string;
  yes_price: number;
  no_price: number;
  contract_address: string;
}

interface Trade {
  id: string;
  side: string;
  action: string;
  shares: number;
  usdc_amount: number;
  created_at: string;
}

export default function MarketDetailPage() {
  const params = useParams();
  const marketId = params.id as string;
  const [market, setMarket] = useState<Market | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [loading, setLoading] = useState(true);
  const [chartRefreshKey, setChartRefreshKey] = useState(0);

  const fetchMarket = useCallback(() => {
    fetch("/api/markets", { cache: "no-store" })
      .then((res) => res.json())
      .then((markets) => {
        const found = Array.isArray(markets)
          ? markets.find((m: Market) => m.id === marketId)
          : null;
        setMarket(found || null);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [marketId]);

  const fetchTrades = useCallback(() => {
    fetch(`/api/markets/${marketId}/trades?t=${Date.now()}`, { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        setTrades(Array.isArray(data) ? data : []);
      })
      .catch(() => {});
  }, [marketId]);

  useEffect(() => {
    fetchMarket();
    fetchTrades();
  }, [fetchMarket, fetchTrades]);

  const handleTradeComplete = () => {
    fetchMarket();
    fetchTrades();
    setChartRefreshKey((k) => k + 1);
  };

  if (loading) {
    return <div className="text-gray-500 text-sm">Loading market...</div>;
  }

  if (!market) {
    return <div className="text-gray-500 text-sm">Market not found.</div>;
  }

  return (
    <div>
      <h1 className="text-xl font-bold text-white mb-2">{market.question}</h1>
      <div className="flex gap-4 mb-6">
        <span className="text-green-400 text-sm">
          YES: {Math.round(market.yes_price * 100)}&cent;
        </span>
        <span className="text-red-400 text-sm">
          NO: {Math.round(market.no_price * 100)}&cent;
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <PriceChart marketId={marketId} refreshKey={chartRefreshKey} />

          {/* Recent trades */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-5">
            <h3 className="text-sm font-semibold text-gray-400 mb-3">Recent Trades</h3>
            {trades.length === 0 ? (
              <p className="text-gray-600 text-sm">No trades yet.</p>
            ) : (
              <div className="space-y-2">
                {trades.map((t) => (
                  <div
                    key={t.id}
                    className="flex justify-between text-sm border-b border-gray-800 pb-2"
                  >
                    <span className={t.action === "buy" ? "text-green-400" : "text-red-400"}>
                      {t.action.toUpperCase()} {t.shares} {t.side.toUpperCase()}
                    </span>
                    <span className="text-gray-500">
                      ${t.usdc_amount.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <TradeWidget
            marketId={marketId}
            yesPrice={market.yes_price}
            noPrice={market.no_price}
            onTradeComplete={handleTradeComplete}
          />
        </div>
      </div>
    </div>
  );
}
