"use client";
import { useState, useCallback, useEffect, useRef } from "react";
import {
  CheckCircle,
  XCircle,
  Loader2,
  RotateCcw,
  ExternalLink,
  ArrowDown,
  Monitor,
  Server,
  ChevronDown,
  Search,
  Zap,
} from "lucide-react";
import { x402axios } from "../../lib/x402-axios";
import type { FlowStep } from "../../lib/x402-axios";
import { STEP_DEFS, FlowState } from "./DemoInterface";
import StepCard from "./StepCard";
import HTSIdentityPassport from "./HTSIdentityPassport";
import HCSLiveTrustFeed from "./HCSLiveTrustFeed";
import FeedbackWidget from "./FeedbackWidget";
import styles from "./index.module.css";
import type { ProtectedApiDef } from "../../lib/protected-apis-config";
import { formatHbar, formatUsdc } from "../../lib/protected-apis-config";

// ── helpers ───────────────────────────────────────────────────────────────

function initialFlowState(): FlowState {
  const state: Partial<FlowState> = {};
  STEP_DEFS.forEach((s) => {
    state[s.id] = { status: "pending" };
  });
  return state as FlowState;
}

// ── API Selector Dropdown ─────────────────────────────────────────────────

function ApiSelector({
  apis,
  selected,
  onSelect,
  disabled,
}: {
  apis: ProtectedApiDef[];
  selected: ProtectedApiDef | null;
  onSelect: (api: ProtectedApiDef) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const filtered = apis.filter(
    (a) =>
      a.name.toLowerCase().includes(search.toLowerCase()) ||
      a.category.toLowerCase().includes(search.toLowerCase()) ||
      a.description.toLowerCase().includes(search.toLowerCase()),
  );

  // group by category
  const grouped: Record<string, ProtectedApiDef[]> = {};
  for (const api of filtered) {
    (grouped[api.category] ??= []).push(api);
  }

  return (
    <div ref={ref} className="relative">
      {/* Trigger */}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-2 px-4 py-3 bg-zinc-800/60 border border-pink-200/30 rounded-xl text-left text-sm disabled:opacity-40 disabled:cursor-not-allowed hover:border-pink-400/50 transition-colors"
      >
        {selected ? (
          <span className="flex items-center gap-2 min-w-0">
            <span className="text-lg leading-none">{selected.icon}</span>
            <span className="font-medium text-white truncate">
              {selected.name}
            </span>
            <span className="text-pink-300 text-xs font-mono shrink-0">
              {formatHbar(selected.price)}
            </span>
          </span>
        ) : (
          <span className="text-zinc-400">Select an API to call…</span>
        )}
        <ChevronDown
          className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {/* Dropdown panel */}
      {open && (
        <div className="absolute z-50 mt-2 w-full bg-zinc-900 border border-pink-200/30 rounded-xl shadow-2xl overflow-hidden">
          {/* Search */}
          <div className="p-2 border-b border-zinc-700">
            <div className="flex items-center gap-2 px-3 py-2 bg-zinc-800 rounded-lg">
              <Search className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
              <input
                autoFocus
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search APIs…"
                className="bg-transparent text-sm text-white placeholder-zinc-500 outline-none w-full"
              />
            </div>
          </div>

          {/* API list */}
          <div className="max-h-72 overflow-y-auto">
            {Object.entries(grouped).map(([category, items]) => (
              <div key={category}>
                <p className="px-3 pt-2 pb-1 text-xs font-semibold text-zinc-500 uppercase tracking-wider">
                  {category}
                </p>
                {items.map((api) => (
                  <button
                    key={api.path}
                    type="button"
                    onClick={() => {
                      onSelect(api);
                      setOpen(false);
                      setSearch("");
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-left hover:bg-pink-600/20 transition-colors ${selected?.path === api.path ? "bg-pink-600/30" : ""}`}
                  >
                    <span className="text-base leading-none w-5 shrink-0">
                      {api.icon}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium text-white">
                        {api.name}
                      </span>
                      <span className="block text-xs text-zinc-400 truncate">
                        {api.description}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-xs font-mono text-pink-300">
                        {formatHbar(api.price)}
                      </span>
                      <span className="block text-xs text-zinc-500">
                        {formatUsdc(api.priceToken)} USDC
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            ))}
            {filtered.length === 0 && (
              <p className="px-4 py-6 text-center text-sm text-zinc-500">
                No APIs found
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Pricing Badge ─────────────────────────────────────────────────────────

function PricingBadge({ api }: { api: ProtectedApiDef }) {
  return (
    <div className="flex flex-wrap gap-2 mt-3">
      <div className="flex items-center gap-1.5 px-2.5 py-1 bg-pink-600/20 border border-pink-400/30 rounded-lg">
        <Zap className="w-3 h-3 text-pink-400" />
        <span className="text-xs font-mono text-pink-200">
          {formatHbar(api.price)} HBAR
        </span>
      </div>
      <div className="flex items-center gap-1.5 px-2.5 py-1 bg-emerald-600/20 border border-emerald-400/30 rounded-lg">
        <span className="text-xs font-mono text-emerald-300">
          {formatUsdc(api.priceToken)} USDC
        </span>
      </div>
      <div className="flex items-center gap-1.5 px-2.5 py-1 bg-zinc-700/50 border border-zinc-600/30 rounded-lg">
        <code className="text-xs text-zinc-300">{api.path}</code>
      </div>
    </div>
  );
}

const defaultAPIResponse = {
  data: {
    select_api:
      "select an API and click on 'pay and call' to see the flow in action!",
    response:
      "Api response will appear here after successful payment and API call",
  },
  txHash: "your-transaction-hash",
  amountPaid: "0",
  apiName: "Your API Name",
  totalMs: 3456,
};

// ── Main Component ────────────────────────────────────────────────────────

export default function APICallUI() {
  const [apis, setApis] = useState<ProtectedApiDef[]>([]);
  const [selected, setSelected] = useState<ProtectedApiDef | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingApis, setLoadingApis] = useState(true);
  const [flow, setFlow] = useState<FlowState>(initialFlowState());
  const [hcsRefreshTrigger, setHcsRefreshTrigger] = useState(0);
  const [result, setResult] = useState<{
    data?: any;
    txHash?: string;
    error?: string;
    totalMs?: number;
    amountPaid?: string;
    apiName?: string;
  } | null>(null);

  const DEMO_PRIVATE_KEY = process.env.NEXT_PUBLIC_DEMO_PRIVATE_KEY;
  const DEMO_ACCOUNT_ID = process.env.NEXT_PUBLIC_DEMO_BUYER_ACCOUNT_ID;
  const DEMO_AGENT_ID = process.env.NEXT_PUBLIC_DEMO_AGENT_ID ?? null;
  const network =
    process.env.NEXT_PUBLIC_HEDERA_NETWORK === "hedera-mainnet"
      ? "mainnet"
      : "testnet";

  // Fetch live pricing from the server
  useEffect(() => {
    fetch("/api/pricing")
      .then((r) => r.json())
      .then((d) => {
        setApis(d.apis ?? []);
        if (d.apis?.length) setSelected(d.apis[0]);
      })
      .catch(() => {})
      .finally(() => setLoadingApis(false));

    setResult(defaultAPIResponse);
  }, []);

  const applyStep = useCallback((step: FlowStep) => {
    setFlow((prev) => ({
      ...prev,
      [step.id]: {
        status: step.status,
        detail: step.detail,
        elapsedMs: step.elapsedMs,
      },
    }));
  }, []);

  const makeRequest = async () => {
    if (!selected) return;
    if (!DEMO_PRIVATE_KEY || !DEMO_ACCOUNT_ID) {
      setResult({
        error:
          "NEXT_PUBLIC_DEMO_PRIVATE_KEY or NEXT_PUBLIC_DEMO_BUYER_ACCOUNT_ID is not set in .env.local",
      });
      return;
    }

    setLoading(true);
    setFlow(initialFlowState());

    const API_URL = `${window.location.origin}${selected.path}`;
    const t0 = performance.now();

    // Step 0: Fetch HTS Identity (UI-only pre-payment step)
    applyStep({ id: "hts_identity", status: "active", elapsedMs: 0 });
    await new Promise<void>((r) => setTimeout(r, 600));
    applyStep({ id: "hts_identity", status: "done", elapsedMs: 600 });

    try {
      const res = await x402axios.get(API_URL, {
        privateKey: DEMO_PRIVATE_KEY,
        accountId: DEMO_ACCOUNT_ID,
        preferToken: false,
        onStep: applyStep,
      });

      const totalMs = Math.round(performance.now() - t0);
      setResult({
        data: res.data,
        txHash: res.paymentInfo?.transactionHash,
        amountPaid: selected.price,
        apiName: selected.name,
        totalMs,
      });

      // hcs_attestation step is driven by the FeedbackWidget — stays pending here
    } catch (err: any) {
      setFlow((prev) => {
        const next = { ...prev };
        const activeId = STEP_DEFS.find(
          (s) => next[s.id].status === "active",
        )?.id;
        if (activeId) next[activeId] = { status: "error", detail: err.message };
        return next;
      });
      setResult({ error: err.message || String(err) });
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setFlow(initialFlowState());
    setResult(defaultAPIResponse);
  };

  const allDone = STEP_DEFS.every((s) => flow[s.id].status === "done");

  const stepEntries = STEP_DEFS.map((def, index) => ({
    def,
    index,
    state: flow[def.id],
  }));

  const activeEntry = stepEntries.find(
    (entry) => entry.state.status === "active",
  );
  const doneEntries = stepEntries.filter(
    (entry) => entry.state.status === "done",
  );
  const errorEntry = stepEntries.find(
    (entry) => entry.state.status === "error",
  );

  const currentEntry =
    activeEntry ??
    errorEntry ??
    (doneEntries.length ? doneEntries[doneEntries.length - 1] : null);

  const visibleEntries = stepEntries
    .filter(
      (entry) =>
        entry.state.status === "active" ||
        entry.state.status === "done" ||
        entry.state.status === "error",
    )
    .sort((a, b) => b.index - a.index);

  return (
    <div className="min-h-screen bg-transparent pt-0 pb-20">
      <div className="max-w-5xl">
        <p className="text-white/70 text-sm mb-5">
          Select a protected API endpoint, then watch the agent discover the
          price, sign a Hedera transaction for{" "}
          <strong>exactly that amount</strong>, and settle on-chain.
        </p>
        <div className={styles["hedera_api_call_layout"]}>
          {/* ── Left panel ── */}
          <div className={styles["hedera_api_call_flow"]}>
            <div className="bg-transparent rounded-xl border p-5 border-pink-200/30 space-y-4">
              <div>
                <h2 className="font-bold text-pink-300 mb-1">Choose an API</h2>
                <p className="text-xs text-zinc-400 mb-3">
                  Each endpoint has a different price. The exact amount is
                  deducted on payment.
                </p>

                {/* API dropdown */}
                {loadingApis ? (
                  <div className="flex items-center gap-2 px-4 py-3 bg-zinc-800/60 border border-pink-200/20 rounded-xl">
                    <Loader2 className="w-4 h-4 animate-spin text-pink-400" />
                    <span className="text-sm text-zinc-400">Loading APIs…</span>
                  </div>
                ) : (
                  <ApiSelector
                    apis={apis}
                    selected={selected}
                    onSelect={(api) => {
                      setSelected(api);
                      reset();
                    }}
                    disabled={loading}
                  />
                )}

                {/* Pricing badges */}
                {selected && <PricingBadge api={selected} />}

                {/* Description */}
                {selected && (
                  <p className="mt-2 text-xs text-zinc-400">
                    {selected.description}
                  </p>
                )}
              </div>

              {/* CTA */}
              {!loading && !allDone && (
                <button
                  onClick={makeRequest}
                  disabled={!DEMO_PRIVATE_KEY || !DEMO_ACCOUNT_ID || !selected}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-pink-500 text-white rounded-lg font-medium hover:bg-pink-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-sm"
                >
                  <Zap className="w-4 h-4" />
                  {selected
                    ? `Pay & Call ${selected.icon} ${selected.name}`
                    : "Select an API first"}
                </button>
              )}

              {loading && (
                <button
                  disabled
                  className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-zinc-800 text-white rounded-lg font-medium opacity-70 cursor-not-allowed text-sm"
                >
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Processing payment…
                </button>
              )}

              {allDone && !loading && (
                <button
                  onClick={reset}
                  className="w-full flex items-center justify-center gap-2 px-5 py-3 border border-pink-200/30 text-pink-300 rounded-lg font-medium hover:bg-pink-600/10 transition-colors text-sm"
                >
                  <RotateCcw className="w-4 h-4" />
                  Run Again
                </button>
              )}

              {result?.error && (
                <div className="p-3 bg-red-950/60 border border-red-500/30 rounded-lg text-xs text-red-300 font-mono break-all">
                  {result.error}
                </div>
              )}
            </div>

            <div className={styles["hedera_api_call_flow"]}>
              {result?.txHash && (
                <div className="bg-transparent rounded-xl border border-pink-200/30 p-4 space-y-3">
                  <p className="text-md font-bold text-pink-300 uppercase tracking-wide">
                    Settlement
                  </p>

                  {/* Amount paid */}
                  {result.amountPaid && (
                    <div className="flex items-center justify-between bg-pink-600/10 border border-pink-400/20 rounded-lg px-3 py-2">
                      <span className="text-xs text-zinc-400">
                        Amount deducted
                      </span>
                      <span className="text-sm font-mono font-bold text-pink-300">
                        {formatHbar(result.amountPaid)} HBAR
                      </span>
                    </div>
                  )}

                  <div>
                    <p className="text-xs text-zinc-400 mb-1">
                      Transaction Hash
                    </p>
                    <code className="block text-xs font-mono text-zinc-200 break-all">
                      {result.txHash}
                    </code>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-xs text-zinc-400">
                      Total time:{" "}
                      <strong className="text-white">{result.totalMs}ms</strong>
                    </span>
                    <a
                      href={`https://hashscan.io/${network}/transaction/${result.txHash}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-pink-300 hover:text-pink-100 transition-colors"
                    >
                      HashScan
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}

              {result?.data && (
                <div className="bg-transparent rounded-xl border border-pink-200/30 p-4">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-md font-bold text-pink-300 uppercase tracking-wide">
                      API Response
                    </span>
                    <span className="bg-emerald-900/60 text-emerald-300 px-1.5 py-0.5 rounded text-xs font-medium">
                      200 OK
                    </span>
                    {result.apiName && (
                      <span className="text-xs text-zinc-500">
                        {result.apiName}
                      </span>
                    )}
                  </div>
                  <pre className="bg-zinc-800/60 text-zinc-100 rounded-lg p-3 text-xs overflow-x-auto font-mono max-h-30 overflow-y-auto">
                    {JSON.stringify(result.data, null, 2)}
                  </pre>
                </div>
              )}

              {result?.txHash && (
                <FeedbackWidget
                  key={result.txHash}
                  agentId={DEMO_AGENT_ID}
                  txHash={result.txHash}
                  clientAddress={DEMO_ACCOUNT_ID}
                  onAttested={() => setHcsRefreshTrigger((n) => n + 1)}
                  applyStep={applyStep}
                />
              )}
            </div>
          </div>

          {/* ── Right: Hedera Service Hub panels ── */}
          <div className="lg:col-span-1 flex flex-col gap-3">
            <HTSIdentityPassport agentId={DEMO_AGENT_ID} />
            <HCSLiveTrustFeed agentId={DEMO_AGENT_ID} refreshTrigger={hcsRefreshTrigger} />
          </div>

          {/* ── Middle: live flow diagram ── */}
          <div className="lg:col-span-3">
            <div className="bg-transparent rounded-xl mt-4 flex flex-col">
              <div className="flex items-start mb-6 w-full justify-between gap-6">
                <p className="text-lg font-medium text-white-400 uppercase tracking-wide mb-4">
                  Payment Flow — Live
                </p>
                <div className="w-[22%] max-w-xs shrink-0 rounded-xl">
                  <p className="text-xs uppercase tracking-wide text-zinc-400 mb-2">
                    Current Step
                  </p>
                  {currentEntry ? (
                    <div className="flex items-start gap-2">
                      {currentEntry.state.status === "active" && (
                        <Loader2 className="w-4 h-4 mt-0.5 animate-spin text-pink-300" />
                      )}
                      {currentEntry.state.status === "done" && (
                        <CheckCircle className="w-4 h-4 mt-0.5 text-emerald-400" />
                      )}
                      {currentEntry.state.status === "error" && (
                        <XCircle className="w-4 h-4 mt-0.5 text-red-400" />
                      )}
                      <div>
                        <p className="text-sm text-pink-200 font-medium">
                          Step {currentEntry.index + 1}
                        </p>
                        <p className="text-xs text-zinc-300">
                          {currentEntry.def.label}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2">
                      <p className="text-xs text-zinc-500">Waiting to start</p>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex rounded-xl w-full justify-between gap-6">
                <div className="space-y-2 w-[97%]">
                  {STEP_DEFS.map((def, i) => (
                    <div key={def.id}>
                      <StepCard def={def} state={flow[def.id]} index={i} />
                      {i < STEP_DEFS.length - 1 && (
                        <div className="flex justify-center my-1">
                          <ArrowDown
                            className={[
                              "w-4 h-4 transition-colors duration-300",
                              flow[def.id].status === "done"
                                ? "text-emerald-400"
                                : "text-zinc-600",
                            ].join(" ")}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
