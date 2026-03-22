"use client";

import { useState, useEffect } from "react";
import { ExternalLink, ChevronDown, ChevronUp, Fingerprint, Loader2, AlertCircle } from "lucide-react";

interface AgentCardData {
  name?: string;
  description?: string;
  capabilities?: string[];
  owner?: { address?: string; publicKey?: string };
  protocols?: string[];
  supportedNetworks?: string[];
  [key: string]: unknown;
}

interface IdentityData {
  agentId: string;
  tokenAddress?: string;
  tokenId?: string;
  mintTransactionHash?: string;
  walletAddress?: string;
  verified?: boolean;
  agentCard?: AgentCardData;
  createdAt?: string;
}

interface Props {
  agentId: string | null;
}

export default function HTSIdentityPassport({ agentId }: Props) {
  const [identity, setIdentity] = useState<IdentityData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMetadata, setShowMetadata] = useState(false);

  useEffect(() => {
    if (!agentId) return;

    setLoading(true);
    setError(null);

    fetch(`/api/erc8004/identity?agentId=${encodeURIComponent(agentId)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.success && data.identity) {
          setIdentity(data.identity);
        } else {
          setError(data.error || "Identity not found");
        }
      })
      .catch(() => setError("Failed to fetch identity"))
      .finally(() => setLoading(false));
  }, [agentId]);

  // tokenAddress is stored as "0.0.XXXXX:N" (token:serial) for HTS mints,
  // or as a plain token ID / EVM address for other paths.
  const rawAddr = identity?.tokenAddress || identity?.tokenId || "";
  const colonIdx = rawAddr.indexOf(":");
  const htsTokenId = colonIdx > -1 ? rawAddr.slice(0, colonIdx) : rawAddr || null;
  const htsSerial = colonIdx > -1 ? rawAddr.slice(colonIdx + 1) : null;

  const networkRaw = process.env.NEXT_PUBLIC_HEDERA_NETWORK || "hedera-testnet";
  const networkShort = networkRaw.replace("hedera-", ""); // "testnet" or "mainnet"
  const hashScanUrl = htsTokenId
    ? htsSerial
      ? `https://hashscan.io/${networkShort}/token/${htsTokenId}/instance/${htsSerial}`
      : `https://hashscan.io/${networkShort}/token/${htsTokenId}`
    : null;

  return (
    <div className="rounded-xl border border-pink-200/30 bg-transparent p-4 space-y-3">
      {/* Header */}
      <div className="flex items-center gap-2">
        <div className="w-6 h-6 rounded-md bg-violet-900/60 border border-violet-400/30 flex items-center justify-center shrink-0">
          <Fingerprint className="w-3.5 h-3.5 text-violet-300" />
        </div>
        <p className="text-xs font-medium text-zinc-400 uppercase tracking-wide">
          HTS Identity Passport
        </p>
        {identity?.verified && (
          <span className="ml-auto text-xs font-medium bg-emerald-900/50 text-emerald-300 border border-emerald-500/30 px-1.5 py-0.5 rounded">
            Verified
          </span>
        )}
      </div>

      {/* Content */}
      {!agentId ? (
        <div className="flex items-center gap-2 text-xs text-zinc-500">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          Set <code className="font-mono mx-1">NEXT_PUBLIC_DEMO_AGENT_ID</code> to enable
        </div>
      ) : loading ? (
        <div className="flex items-center gap-2 text-xs text-zinc-400 py-2">
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          Querying mirror node…
        </div>
      ) : error ? (
        <div className="flex items-center gap-2 text-xs text-red-400">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          {error}
        </div>
      ) : identity ? (
        <div className="space-y-2">
          {/* Agent name */}
          {identity.agentCard?.name && (
            <p className="text-sm font-semibold text-white truncate">
              {identity.agentCard.name}
            </p>
          )}

          {/* Token ID + Serial */}
          <div className="space-y-1">
            {htsTokenId ? (
              <div className="flex flex-wrap gap-1.5">
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-zinc-500 mb-0.5">HTS Token ID</p>
                  <code className="text-xs font-mono text-violet-300 bg-violet-900/20 border border-violet-500/20 px-2 py-1 rounded block truncate">
                    {htsTokenId}
                  </code>
                </div>
                {htsSerial && (
                  <div className="shrink-0">
                    <p className="text-xs text-zinc-500 mb-0.5">Serial</p>
                    <code className="text-xs font-mono text-violet-300 bg-violet-900/20 border border-violet-500/20 px-2 py-1 rounded block">
                      #{htsSerial}
                    </code>
                  </div>
                )}
              </div>
            ) : (
              <span className="text-xs text-zinc-600 italic">Not minted on-chain</span>
            )}
          </div>

          {/* Wallet address */}
          {identity.walletAddress && (
            <div className="space-y-1">
              <p className="text-xs text-zinc-500">Wallet Address</p>
              <code className="text-xs font-mono text-zinc-300 break-all">
                {identity.walletAddress}
              </code>
            </div>
          )}

          {/* Capabilities */}
          {identity.agentCard?.capabilities && identity.agentCard.capabilities.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {identity.agentCard.capabilities.slice(0, 3).map((cap) => (
                <span
                  key={cap}
                  className="text-xs bg-zinc-800 text-zinc-300 border border-zinc-700 px-1.5 py-0.5 rounded"
                >
                  {cap}
                </span>
              ))}
              {identity.agentCard.capabilities.length > 3 && (
                <span className="text-xs text-zinc-500">
                  +{identity.agentCard.capabilities.length - 3} more
                </span>
              )}
            </div>
          )}

          {/* Action row */}
          <div className="flex items-center gap-2 pt-1">
            {hashScanUrl && (
              <a
                href={hashScanUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-pink-300 hover:text-pink-100 transition-colors"
              >
                View on HashScan <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              onClick={() => setShowMetadata((v) => !v)}
              className="ml-auto inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              View On-Chain Data
              {showMetadata ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </div>

          {/* Raw metadata toggle */}
          {showMetadata && (
            <pre className="bg-zinc-900/70 border border-zinc-700/50 rounded-lg p-3 text-xs font-mono text-zinc-200 overflow-x-auto max-h-48 whitespace-pre-wrap break-words">
              {JSON.stringify(identity.agentCard, null, 2)}
            </pre>
          )}
        </div>
      ) : null}
    </div>
  );
}
