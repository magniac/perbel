"use client";

import { useEffect, useState, useCallback } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

interface PriceChartProps {
  marketId: string;
  refreshKey?: number;
}

interface Snapshot {
  yes_price: number;
  no_price: number;
  recorded_at: string;
}

interface ChartPoint {
  time: string;
  YES: number;
  NO: number;
}

export function PriceChart({ marketId, refreshKey }: PriceChartProps) {
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [interval, setInterval] = useState("1h");
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(() => {
    setLoading(true);
    fetch(`/api/markets/${marketId}/price-history?interval=${interval}&t=${Date.now()}`, {
      cache: "no-store",
    })
      .then((res) => res.json())
      .then((d: Snapshot[]) => {
        const points = (Array.isArray(d) ? d : []).map((s) => ({
          time: new Date(s.recorded_at).toLocaleString(undefined, {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }),
          YES: Math.round(s.yes_price * 100) / 100,
          NO: Math.round(s.no_price * 100) / 100,
        }));
        setChartData(points);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [marketId, interval]);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshKey]);

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-gray-400">Price History</h3>
        <div className="flex gap-1">
          {["1h", "4h", "1d"].map((i) => (
            <button
              key={i}
              onClick={() => setInterval(i)}
              className={`px-2 py-1 text-xs rounded transition-colors ${
                interval === i
                  ? "bg-blue-600 text-white"
                  : "bg-gray-800 text-gray-400 hover:text-white"
              }`}
            >
              {i.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="h-64 flex items-center justify-center text-gray-500 text-sm">
          Loading...
        </div>
      ) : chartData.length === 0 ? (
        <div className="h-64 flex items-center justify-center text-gray-500 text-sm">
          No price data yet. Trade to generate data.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
            <XAxis
              dataKey="time"
              tick={{ fill: "#6b7280", fontSize: 11 }}
              tickLine={false}
            />
            <YAxis
              domain={[0, 1]}
              tick={{ fill: "#6b7280", fontSize: 11 }}
              tickLine={false}
              tickFormatter={(v) => `${Math.round(v * 100)}¢`}
            />
            <Tooltip
              contentStyle={{
                backgroundColor: "#111827",
                border: "1px solid #374151",
                borderRadius: "6px",
                fontSize: "12px",
              }}
              labelStyle={{ color: "#9ca3af" }}
              formatter={(v) => [`${(Number(v) * 100).toFixed(1)}¢`]}
            />
            <Line
              type="monotone"
              dataKey="YES"
              stroke="#4ade80"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="NO"
              stroke="#f87171"
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  );
}
