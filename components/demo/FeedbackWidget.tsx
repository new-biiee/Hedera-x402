"use client";

import { useState } from "react";
import { Loader2, Star, ShieldCheck } from "lucide-react";
import type { FlowStep } from "@/lib/x402-axios";

interface Props {
  agentId: string | null;
  txHash?: string;
  clientAddress?: string;
  /** Called after a successful HCS attestation so the trust feed can refresh. */
  onAttested: () => void;
  /** Optional: drives the hcs_attestation step in the flow panel. */
  applyStep?: (step: FlowStep) => void;
}

export default function FeedbackWidget({
  agentId,
  txHash,
  clientAddress,
  onAttested,
  applyStep,
}: Props) {
  const [hovered, setHovered] = useState(0);
  const [selected, setSelected] = useState(0);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ hash?: string; error?: string } | null>(null);

  const handleSubmit = async () => {
    if (!selected || !agentId) return;
    setLoading(true);
    const start = Date.now();
    applyStep?.({ id: "hcs_attestation", status: "active", elapsedMs: 0 });
    try {
      const res = await fetch("/api/erc8004/reputation/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId,
          overallScore: selected,
          reliabilityScore: selected,
          speedScore: selected,
          accuracyScore: selected,
          tags: ["user-rating", "demo"],
          comment: comment.trim() || undefined,
          paymentHash: txHash,
          clientAddress: clientAddress || "anonymous",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Submission failed");
      applyStep?.({ id: "hcs_attestation", status: "done", elapsedMs: Date.now() - start });
      setResult({ hash: json.attestationHash });
      onAttested();
    } catch (err: any) {
      applyStep?.({ id: "hcs_attestation", status: "error", detail: (err as Error).message });
      setResult({ error: err.message });
    } finally {
      setLoading(false);
    }
  };

  if (result) {
    return (
      <div className="flex items-start gap-2 bg-emerald-950/40 border border-emerald-500/30 rounded-xl px-3 py-2.5">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          {result.error ? (
            <p className="text-xs text-red-400">{result.error}</p>
          ) : (
            <>
              <p className="text-xs font-medium text-emerald-300">
                Attested on HCS ✓
              </p>
              {result.hash && (
                <code className="text-xs font-mono text-zinc-400 break-all">
                  {result.hash}
                </code>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-zinc-800/50 border border-pink-200/10 rounded-xl p-3 space-y-2.5">
      <p className="text-xs font-medium text-zinc-300">
        Rate this response — your score will be attested on-chain via HCS
      </p>

      {/* Star selector */}
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onMouseEnter={() => setHovered(n)}
            onMouseLeave={() => setHovered(0)}
            onClick={() => setSelected(n)}
            className="p-0.5 transition-transform hover:scale-110"
          >
            <Star
              className={`w-5 h-5 transition-colors ${
                n <= (hovered || selected)
                  ? "text-amber-400 fill-amber-400"
                  : "text-zinc-600"
              }`}
            />
          </button>
        ))}
        {selected > 0 && (
          <span className="ml-2 text-xs text-zinc-400">{selected}/5</span>
        )}
      </div>

      {/* Optional comment — appears after a star is picked */}
      {selected > 0 && (
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Optional comment (e.g. accurate, fast, helpful…)"
          rows={2}
          style={{ outline: "none" }}
          className="w-full resize-none bg-zinc-900/60 border border-zinc-700/60 rounded-lg px-3 py-2 text-xs text-zinc-200 placeholder-zinc-600 transition-colors"
        />
      )}

      <button
        onClick={handleSubmit}
        disabled={!selected || loading || !agentId}
        className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-xs font-medium transition-colors"
      >
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <ShieldCheck className="w-3.5 h-3.5" />
        )}
        {loading ? "Submitting…" : "Submit HCS Attestation"}
      </button>
    </div>
  );
}
