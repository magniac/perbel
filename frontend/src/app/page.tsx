"use client";

import { useEffect, useState } from "react";
import { MarketCard } from "@/components/MarketCard";

interface Market {
  id: string;
  question: string;
  yes_price: number;
  no_price: number;
}

export default function Home() {
  const [markets, setMarkets] = useState<Market[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/markets", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => {
        setMarkets(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white mb-2">Markets</h1>
        <p className="text-gray-400 text-sm">
          Trade YES/NO shares on open-ended questions. Prices float between 0&cent; and 100&cent;.
        </p>
      </div>

      {loading ? (
        <div className="text-gray-500 text-sm">Loading markets...</div>
      ) : markets.length === 0 ? (
        <div className="text-gray-500 text-sm">
          No active markets yet. Be the first to propose one!
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {markets.map((m) => (
            <MarketCard
              key={m.id}
              id={m.id}
              question={m.question}
              yesPrice={m.yes_price}
              noPrice={m.no_price}
            />
          ))}
        </div>
      )}
    </div>
  );
}
