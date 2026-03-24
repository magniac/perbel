"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface Holding {
  market_id: string;
  question: string;
  yes_shares: number;
  no_shares: number;
  yes_price: number;
  no_price: number;
  value: number;
}

interface Portfolio {
  balance: number;
  holdings: Holding[];
  totalValue: number;
}

export default function PortfolioPage() {
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/portfolio")
      .then((res) => {
        if (!res.ok) throw new Error("Not authenticated");
        return res.json();
      })
      .then(setPortfolio)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="text-gray-500 text-sm">Loading portfolio...</div>;
  if (error) return <div className="text-red-400 text-sm">{error}</div>;
  if (!portfolio) return null;

  return (
    <div>
      <h1 className="text-2xl font-bold text-white mb-6">Portfolio</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-5">
          <p className="text-xs text-gray-500 mb-1">USDC Balance</p>
          <p className="text-2xl font-bold text-white">
            ${portfolio.balance.toFixed(2)}
          </p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-5">
          <p className="text-xs text-gray-500 mb-1">Holdings Value</p>
          <p className="text-2xl font-bold text-green-400">
            ${portfolio.totalValue.toFixed(2)}
          </p>
        </div>
        <div className="bg-gray-900 border border-gray-800 rounded-lg p-5">
          <p className="text-xs text-gray-500 mb-1">Total Value</p>
          <p className="text-2xl font-bold text-white">
            ${(portfolio.balance + portfolio.totalValue).toFixed(2)}
          </p>
        </div>
      </div>

      <h2 className="text-lg font-semibold text-white mb-4">Holdings</h2>

      {portfolio.holdings.length === 0 ? (
        <p className="text-gray-500 text-sm">No holdings yet. Start trading!</p>
      ) : (
        <div className="space-y-3">
          {portfolio.holdings.map((h) => (
            <Link key={h.market_id} href={`/markets/${h.market_id}`}>
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 hover:border-gray-700 transition-colors">
                <p className="text-sm text-gray-300 mb-2">{h.question}</p>
                <div className="flex gap-6 text-sm">
                  {h.yes_shares > 0 && (
                    <span className="text-green-400">
                      {h.yes_shares} YES @ {Math.round(h.yes_price * 100)}&cent;
                    </span>
                  )}
                  {h.no_shares > 0 && (
                    <span className="text-red-400">
                      {h.no_shares} NO @ {Math.round(h.no_price * 100)}&cent;
                    </span>
                  )}
                  <span className="text-gray-400 ml-auto">
                    Value: ${h.value.toFixed(2)}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
