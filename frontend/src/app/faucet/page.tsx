"use client";

import { useState } from "react";

export default function FaucetPage() {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const handleClaim = async () => {
    setLoading(true);
    setMessage("");
    setIsError(false);

    try {
      const res = await fetch("/api/faucet", { method: "POST" });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Claim failed");
      }

      setMessage(`Claimed ${data.amount} USDC! Your balance has been updated.`);
    } catch (err) {
      setIsError(true);
      setMessage(err instanceof Error ? err.message : "Claim failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto mt-20 text-center">
      <h1 className="text-2xl font-bold text-white mb-2">Testnet Faucet</h1>
      <p className="text-gray-400 text-sm mb-8">
        Claim 1,000 mock USDC to start trading. Available once every 24 hours.
      </p>

      <button
        onClick={handleClaim}
        disabled={loading}
        className="bg-blue-600 text-white px-8 py-3 rounded-lg text-lg font-medium hover:bg-blue-500 transition-colors disabled:opacity-50"
      >
        {loading ? "Claiming..." : "Claim 1,000 USDC"}
      </button>

      {message && (
        <p className={`mt-4 text-sm ${isError ? "text-red-400" : "text-green-400"}`}>
          {message}
        </p>
      )}
    </div>
  );
}
