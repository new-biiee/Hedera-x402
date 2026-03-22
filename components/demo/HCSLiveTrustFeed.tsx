"use client";

import { useState, useEffect } from "react";
import { ShieldCheck, Loader2, AlertCircle, ExternalLink, Star, ChevronDown, ChevronUp } from "lucide-react";

interface HCSMessage {
  agentId: string;
  score: number;
  clientAddress: string;
  paymentVerified: boolean;
  timestamp: number;
}

interface HCSAudit {
  averageScore: number;
  trustLevel: number;
  trustLevelLabel: string;
  trustLevelColor: string;
  messageCount: number;
  totalFeedback: number;
  verificationNote: string;
}

interface AuditResponse {
  success: boolean;
  topicId?: string;
  network?: string;
  hcsAudit?: HCSAudit;
  messages?: HCSMessage[];
  error?: string;
}

interface Props {
  agentId: string | null;
  refreshTrigger?: number;
}

function StarRating({ score }: { score: number }) {
  const MAX = 5;
  // score is on a 1-5 scale from the feedback API
  const filled = Math.min(MAX, Math.round(score));
  return (
    <span className="inline-flex gap-0.5" title={`${score}/5`}>
      {Array.from({ length: MAX }).map((_, i) => (
        <Star
          key={i}
          className={`w-3 h-3 ${
            i < filled ? "text-amber-400 fill-amber-400" : "text-zinc-600"
          }`}
        />
      ))}
    </span>
  );
}

function formatTimestamp(ts: number): string {
  try {
    return new Date(ts * 1000).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return String(ts);
  }
}

function truncateAddress(addr: string): string {
  if (!addr) return "—";
  if (addr.length <= 16) return addr;
  return `${addr.slice(0, 8)}…${addr.slice(-6)}`;
}

export default function HCSLiveTrustFeed({ agentId, refreshTrigger = 0 }: Props) {
  const [data, setData] = useState<AuditResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!agentId) return;

    setLoading(true);
    setError(null);

    fetch(`/api/erc8004/reputation/audit?agentId=${encodeURIComponent(agentId)}`)
      .then((r) => r.json())
      .then((json: AuditResponse) => {
        if (json.success) {
          setData(json);
        } else {
          setError(json.error || "Audit failed");
        }
      })
      .catch(() => setError("Failed to fetch HCS feed"))
      .finally(() => setLoading(false));
  }, [agentId, refreshTrigger]);

  const audit = data?.hcsAudit;
  const messages = data?.messages ?? [];
  const topicId = data?.topicId;
  const network = data?.network || "hedera-testnet";
  const hashScanNet = network === "hedera-mainnet" ? "mainnet" : "testnet";
  const topicUrl = topicId
    ? `https://hashscan.io/${hashScanNet}/topic/${topicId}`
    : null;

  return (
    <div className="rounded-xl border border-pink-200/30 bg-transparent p-4 space-y-3">
      {/* Header — always visible, click to expand/collapse */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full flex items-center gap-2 text-left"
      >
        <div className="w-6 h-6 rounded-md bg-emerald-900/60 border border-emerald-400/30 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
        </div>
        <p className="text-xs font-medium text-zinc-400 uppercase tracking-wide">
          Live HCS Trust Feed
        </p>

        {/* Compact summary badge shown while collapsed */}
        {!expanded && audit && (
          <span className="ml-auto flex items-center gap-1.5 text-xs text-zinc-400 shrink-0">
            <StarRating score={audit.averageScore} />
            <span className="font-semibold" style={{ color: audit.trustLevelColor || "#6ee7b7" }}>
              {audit.messageCount}
            </span>
          </span>
        )}

        {expanded && audit && (
          <span className="ml-auto text-xs font-semibold text-emerald-300 bg-emerald-900/40 border border-emerald-500/30 px-1.5 py-0.5 rounded flex items-center gap-1 shrink-0">
            <ShieldCheck className="w-3 h-3" />
            Verified by HCS
          </span>
        )}

        <span className="ml-auto shrink-0 text-zinc-500">
          {expanded
            ? <ChevronUp className="w-3.5 h-3.5" />
            : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>

      {/* Expanded body */}
      {expanded && (
        <>
          {!agentId ? (
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              Set <code className="font-mono mx-1">NEXT_PUBLIC_DEMO_AGENT_ID</code> to enable
            </div>
          ) : loading ? (
            <div className="flex items-center gap-2 text-xs text-zinc-400 py-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              Querying HCS topic…
            </div>
          ) : error ? (
            <div className="flex items-center gap-2 text-xs text-red-400">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              {error}
            </div>
          ) : audit ? (
            <>
              {/* Score summary */}
              <div className="bg-zinc-800/40 border border-zinc-700/50 rounded-lg p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <StarRating score={audit.averageScore} />
                  <span
                    className="text-xs font-semibold px-1.5 py-0.5 rounded"
                    style={{ color: audit.trustLevelColor || "#6ee7b7" }}
                  >
                    {audit.trustLevelLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>
                    Avg score:{" "}
                    <strong className="text-white">{audit.averageScore.toFixed(1)}</strong>
                    /5
                  </span>
                  <span>
                    <strong className="text-white">{audit.messageCount}</strong> attestations
                  </span>
                </div>
                {topicUrl && (
                  <a
                    href={topicUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-pink-300 hover:text-pink-100 transition-colors pt-0.5"
                  >
                    Topic {topicId} <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>

              {/* Attestation list */}
              {messages.length === 0 ? (
                <p className="text-xs text-zinc-500 text-center py-2">
                  No attestations yet — submit a rating to create the first one.
                </p>
              ) : (
                <div className="overflow-y-auto max-h-44 space-y-1.5 pr-1">
                  {[...messages].reverse().map((msg, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-2 bg-zinc-800/30 border border-zinc-700/40 rounded-lg px-2.5 py-2"
                    >
                      <ShieldCheck
                        className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5"
                        aria-label="Immutable HCS message"
                      />
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <StarRating score={msg.score} />
                          <span className="text-xs font-mono text-zinc-400">
                            {truncateAddress(msg.clientAddress)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-zinc-500">
                          <span>Consensus:</span>
                          <span className="text-zinc-300 font-mono">
                            {formatTimestamp(msg.timestamp)}
                          </span>
                        </div>
                        {msg.paymentVerified && (
                          <span className="inline-block text-xs bg-blue-900/30 text-blue-300 border border-blue-500/20 px-1 rounded">
                            payment verified
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
