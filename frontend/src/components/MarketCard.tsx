"use client";

import Link from "next/link";

interface MarketCardProps {
  id: string;
  question: string;
  yesPrice: number;
  noPrice: number;
  sparklineData?: number[];
}

export function MarketCard({ id, question, yesPrice, sparklineData }: MarketCardProps) {
  const cents = Math.round(yesPrice * 100);
  const isAboveHalf = yesPrice > 0.5;

  return (
    <Link href={`/markets/${id}`}>
      <div className="bg-gray-900 border border-gray-800 rounded-lg p-5 hover:border-gray-700 transition-colors cursor-pointer h-full flex flex-col justify-between">
        <p className="text-sm text-gray-300 leading-relaxed mb-4">{question}</p>
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs text-gray-500 mb-1">YES Price</p>
            <p className={`text-2xl font-bold ${isAboveHalf ? "text-green-400" : "text-red-400"}`}>
              {cents}&cent;
            </p>
          </div>
          {sparklineData && sparklineData.length > 1 && (
            <MiniSparkline data={sparklineData} />
          )}
        </div>
      </div>
    </Link>
  );
}

function MiniSparkline({ data }: { data: number[] }) {
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const width = 80;
  const height = 30;

  const points = data
    .map((v, i) => {
      const x = (i / (data.length - 1)) * width;
      const y = height - ((v - min) / range) * height;
      return `${x},${y}`;
    })
    .join(" ");

  const isUp = data[data.length - 1] >= data[0];

  return (
    <svg width={width} height={height} className="opacity-60">
      <polyline
        points={points}
        fill="none"
        stroke={isUp ? "#4ade80" : "#f87171"}
        strokeWidth="1.5"
      />
    </svg>
  );
}
