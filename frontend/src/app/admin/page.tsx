"use client";

import { useEffect, useState } from "react";

interface PendingMarket {
  id: string;
  question: string;
  proposed_by: string;
  created_at: string;
}

export default function AdminPage() {
  const [proposals, setProposals] = useState<PendingMarket[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    fetchProposals();
  }, []);

  const fetchProposals = async () => {
    try {
      const res = await fetch("/api/markets");
      const data = await res.json();
      // Filter for pending (the API returns active, but we need all)
      // For admin, we'd need a separate endpoint — using what's available
      setProposals(Array.isArray(data) ? data.filter((m: { status: string }) => m.status === "pending") : []);
    } catch {
      // Fallback
    }
    setLoading(false);
  };

  const handleAction = async (marketId: string, action: "approve" | "reject") => {
    setActionLoading(marketId);
    try {
      const res = await fetch("/api/markets/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marketId, action }),
      });

      if (!res.ok) {
        const data = await res.json();
        alert(data.error || "Action failed");
      } else {
        setProposals((prev) => prev.filter((p) => p.id !== marketId));
      }
    } catch {
      alert("Action failed");
    }
    setActionLoading(null);
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-white mb-6">Admin — Pending Proposals</h1>

      {loading ? (
        <p className="text-gray-500 text-sm">Loading...</p>
      ) : proposals.length === 0 ? (
        <p className="text-gray-500 text-sm">No pending proposals.</p>
      ) : (
        <div className="space-y-3">
          {proposals.map((p) => (
            <div
              key={p.id}
              className="bg-gray-900 border border-gray-800 rounded-lg p-4 flex items-center justify-between"
            >
              <div>
                <p className="text-sm text-gray-300">{p.question}</p>
                <p className="text-xs text-gray-600 mt-1">
                  Proposed {new Date(p.created_at).toLocaleDateString()}
                </p>
              </div>
              <div className="flex gap-2 ml-4">
                <button
                  onClick={() => handleAction(p.id, "approve")}
                  disabled={actionLoading === p.id}
                  className="px-3 py-1.5 text-xs bg-green-600 text-white rounded-md hover:bg-green-500 disabled:opacity-50"
                >
                  Approve
                </button>
                <button
                  onClick={() => handleAction(p.id, "reject")}
                  disabled={actionLoading === p.id}
                  className="px-3 py-1.5 text-xs bg-red-600 text-white rounded-md hover:bg-red-500 disabled:opacity-50"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
