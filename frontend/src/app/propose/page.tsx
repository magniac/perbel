"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ProposePage() {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const res = await fetch("/api/markets/propose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Failed to propose");

      setSuccess(true);
      setTimeout(() => router.push("/"), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to propose market");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto mt-10">
      <h1 className="text-2xl font-bold text-white mb-2">Propose a Market</h1>
      <p className="text-gray-400 text-sm mb-6">
        Submit a question for the community to trade on. An admin will review it.
      </p>

      {success ? (
        <div className="bg-green-900/30 border border-green-800 rounded-lg p-4 text-green-400 text-sm">
          Market proposed successfully! Redirecting...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs text-gray-500 mb-1 block">Question</label>
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              required
              minLength={10}
              rows={3}
              placeholder="Do aliens exist?"
              className="w-full bg-gray-900 border border-gray-700 rounded-md px-3 py-2 text-white placeholder-gray-600 focus:outline-none focus:border-blue-500 resize-none"
            />
          </div>
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <button
            type="submit"
            disabled={loading || question.trim().length < 10}
            className="w-full bg-blue-600 text-white py-2 rounded-md hover:bg-blue-500 transition-colors disabled:opacity-50"
          >
            {loading ? "Submitting..." : "Propose Market"}
          </button>
        </form>
      )}
    </div>
  );
}
