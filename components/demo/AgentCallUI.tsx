"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import {
  Send,
  Loader2,
  CheckCircle,
  XCircle,
  ArrowDown,
  ExternalLink,
  RotateCcw,
  Zap,
  Bot,
  ChevronDown,
  AlertCircle,
} from "lucide-react";
import { x402axios } from "@/lib/x402-axios";
import type { FlowStep } from "@/lib/x402-axios";
import { STEP_DEFS, FlowState, AVAILABLE_LLMS } from "./DemoInterface";
import StepCard from "./StepCard";
import HTSIdentityPassport from "./HTSIdentityPassport";
import HCSLiveTrustFeed from "./HCSLiveTrustFeed";
import FeedbackWidget from "./FeedbackWidget";
import { formatHbar, formatUsdc } from "@/lib/protected-apis-config";
import { AuditResponse } from "./HCSLiveTrustFeed";

// ── Types ─────────────────────────────────────────────────────────────────

type MessageRole = "user" | "agent";
type MessageKind = "text" | "confirmation" | "result" | "error";

interface BaseMessage {
  id: string;
  role: MessageRole;
  kind: MessageKind;
  timestamp: Date;
}

interface TextMessage extends BaseMessage {
  kind: "text";
  content: string;
  llmUsed?: string;
}

interface ConfirmationMessage extends BaseMessage {
  role: "agent";
  kind: "confirmation";
  apiName: string;
  apiIcon: string;
  apiPath: string;
  apiDescription: string;
  price: string;
  priceToken: string;
  llmUsed?: string;
}

interface ResultMessage extends BaseMessage {
  role: "agent";
  kind: "result";
  apiName: string;
  apiIcon: string;
  txHash?: string;
  totalMs?: number;
  data?: any;
  amountPaid?: string;
}

interface ErrorMessage extends BaseMessage {
  role: "agent";
  kind: "error";
  content: string;
}

type ChatMessage =
  | TextMessage
  | ConfirmationMessage
  | ResultMessage
  | ErrorMessage;

// ── Helpers ───────────────────────────────────────────────────────────────

function initialFlowState(): FlowState {
  const state: Partial<FlowState> = {};
  STEP_DEFS.forEach((s) => {
    state[s.id] = { status: "pending" };
  });
  return state as FlowState;
}

function uid() {
  return Math.random().toString(36).slice(2);
}

// ── LLM Selector ──────────────────────────────────────────────────────────

function LLMSelector({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node))
        setOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const current =
    AVAILABLE_LLMS.find((l) => l.id === value) ?? AVAILABLE_LLMS[0];

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-1.5 px-2.5 py-1 bg-zinc-800/60 border border-pink-200/20 rounded-lg text-xs text-pink-200 hover:border-pink-400/40 transition-colors disabled:opacity-40"
      >
        <Bot className="w-3 h-3" />
        {current.name}
        <ChevronDown
          className={`w-3 h-3 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 w-52 bg-zinc-900 border border-pink-200/30 rounded-xl shadow-2xl overflow-hidden">
          {AVAILABLE_LLMS.map((llm) => (
            <button
              key={llm.id}
              type="button"
              disabled={!llm.enabled}
              onClick={() => {
                onChange(llm.id);
                setOpen(false);
              }}
              className={[
                "w-full flex items-center gap-2 px-3 py-2 text-left text-xs transition-colors",
                !llm.enabled
                  ? "opacity-40 cursor-not-allowed"
                  : "hover:bg-pink-600/20",
                llm.id === value
                  ? "bg-pink-600/30 text-white"
                  : "text-zinc-300",
              ].join(" ")}
            >
              {llm.name}
              {!llm.enabled && (
                <span className="ml-auto text-zinc-500">soon</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Message Bubbles ───────────────────────────────────────────────────────

function UserBubble({ msg }: { msg: TextMessage }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[75%] px-4 py-2.5 rounded-2xl rounded-tr-sm bg-pink-600/80 text-white text-sm leading-relaxed">
        {msg.content}
      </div>
    </div>
  );
}

function AgentTextBubble({ msg }: { msg: TextMessage }) {
  return (
    <div className="flex items-start gap-2">
      <div className="w-7 h-7 rounded-full bg-zinc-800 border border-pink-200/20 flex items-center justify-center shrink-0 mt-0.5">
        <Bot className="w-3.5 h-3.5 text-pink-300" />
      </div>
      <div className="max-w-[75%] space-y-1">
        <div className="px-4 py-2.5 rounded-2xl rounded-tl-sm bg-zinc-800/70 border border-pink-200/10 text-zinc-100 text-sm leading-relaxed">
          {msg.content}
        </div>
        {msg.llmUsed && (
          <p className="text-xs text-zinc-500 px-1">{msg.llmUsed}</p>
        )}
      </div>
    </div>
  );
}

function ThinkingBubble() {
  return (
    <div className="flex items-start gap-2">
      <div className="w-7 h-7 rounded-full bg-zinc-800 border border-pink-200/20 flex items-center justify-center shrink-0">
        <Bot className="w-3.5 h-3.5 text-pink-300" />
      </div>
      <div className="px-4 py-2.5 rounded-2xl rounded-tl-sm bg-zinc-800/70 border border-pink-200/10 flex items-center gap-2">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-pink-400" />
        <span className="text-sm text-zinc-400">
          Interpreting your request…
        </span>
      </div>
    </div>
  );
}

function ConfirmationCard({
  msg,
  onConfirm,
  onCancel,
  disabled,
}: {
  msg: ConfirmationMessage;
  onConfirm: () => void;
  onCancel: () => void;
  disabled: boolean;
}) {
  return (
    <div className="flex items-start gap-2">
      <div className="w-7 h-7 rounded-full bg-zinc-800 border border-pink-200/20 flex items-center justify-center shrink-0 mt-0.5">
        <Bot className="w-3.5 h-3.5 text-pink-300" />
      </div>
      <div className="flex-1 max-w-lg bg-zinc-800/70 border border-pink-400/30 rounded-2xl rounded-tl-sm p-4 space-y-3">
        <p className="text-sm text-zinc-200">
          I found a matching API for your request. Here are the details before I
          proceed with payment:
        </p>

        {/* API info */}
        <div className="bg-zinc-900/60 rounded-xl border border-pink-200/20 p-3 space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-xl">{msg.apiIcon}</span>
            <div>
              <p className="text-sm font-semibold text-white">{msg.apiName}</p>
              <p className="text-xs text-zinc-400">{msg.apiDescription}</p>
            </div>
          </div>
          <code className="block text-xs text-pink-300 font-mono">
            {msg.apiPath}
          </code>

          {/* Pricing */}
          <div className="flex gap-2 flex-wrap pt-1">
            <div className="flex items-center gap-1.5 px-2 py-1 bg-pink-600/20 border border-pink-400/30 rounded-lg">
              <Zap className="w-3 h-3 text-pink-400" />
              <span className="text-xs font-mono text-pink-200">
                {formatHbar(msg.price)} HBAR
              </span>
            </div>
            <div className="flex items-center gap-1.5 px-2 py-1 bg-emerald-600/20 border border-emerald-400/30 rounded-lg">
              <span className="text-xs font-mono text-emerald-300">
                {formatUsdc(msg.priceToken)} USDC
              </span>
            </div>
          </div>
        </div>

        <p className="text-xs text-zinc-400">
          Confirming will sign a Hedera transaction for exactly this amount and
          call the API.
        </p>

        {/* Actions */}
        <div className="flex gap-2">
          <button
            onClick={onConfirm}
            disabled={disabled}
            className="flex items-center gap-1.5 px-4 py-2 bg-pink-500 hover:bg-pink-600 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-sm font-medium transition-colors"
          >
            <Zap className="w-3.5 h-3.5" />
            Confirm & Pay
          </button>
          <button
            onClick={onCancel}
            disabled={disabled}
            className="px-4 py-2 border border-zinc-600 text-zinc-300 hover:bg-zinc-700/50 disabled:opacity-40 rounded-lg text-sm transition-colors"
          >
            Cancel
          </button>
        </div>

        {msg.llmUsed && (
          <p className="text-xs text-zinc-500">Interpreted by {msg.llmUsed}</p>
        )}
      </div>
    </div>
  );
}

function ResultCard({ msg }: { msg: ResultMessage }) {
  const network =
    process.env.NEXT_PUBLIC_HEDERA_NETWORK === "hedera-mainnet"
      ? "mainnet"
      : "testnet";

  return (
    <div className="flex items-start gap-2">
      <div className="w-7 h-7 rounded-full bg-emerald-900/60 border border-emerald-400/30 flex items-center justify-center shrink-0 mt-0.5">
        <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
      </div>
      <div className="flex-1 max-w-lg space-y-2">
        {/* Settlement */}
        {msg.txHash && (
          <div className="bg-zinc-800/70 border border-emerald-400/20 rounded-2xl rounded-tl-sm p-3 space-y-2">
            <p className="text-xs font-medium text-emerald-300 uppercase tracking-wide">
              Payment Settled
            </p>
            {msg.amountPaid && (
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-400">Amount paid</span>
                <span className="text-sm font-mono font-bold text-pink-300">
                  {formatHbar(msg.amountPaid)} HBAR
                </span>
              </div>
            )}
            <div>
              <p className="text-xs text-zinc-400 mb-0.5">Tx Hash</p>
              <code className="text-xs font-mono text-zinc-200 break-all">
                {msg.txHash}
              </code>
            </div>
            <div className="flex items-center justify-between">
              {msg.totalMs && (
                <span className="text-xs text-zinc-400">
                  Total: <strong className="text-white">{msg.totalMs}ms</strong>
                </span>
              )}
              <a
                href={`https://hashscan.io/${network}/transaction/${msg.txHash}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-pink-300 hover:text-pink-100 transition-colors"
              >
                HashScan <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        )}

        {/* API response */}
        {msg.data && (
          <div className="bg-zinc-800/70 border border-pink-200/10 rounded-2xl rounded-tl-sm p-3">
            <div className="flex items-center gap-2 mb-2">
              <span className="text-xs font-medium text-zinc-400 uppercase tracking-wide">
                {msg.apiIcon} {msg.apiName} — Response
              </span>
              <span className="bg-emerald-900/60 text-emerald-300 px-1.5 py-0.5 rounded text-xs font-medium">
                200 OK
              </span>
            </div>
            <pre className="bg-zinc-900/60 text-zinc-100 rounded-lg p-3 text-xs overflow-x-auto font-mono max-h-60 whitespace-pre-wrap break-words">
              {JSON.stringify(msg.data, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}

function ErrorBubble({ msg }: { msg: ErrorMessage }) {
  return (
    <div className="flex items-start gap-2">
      <div className="w-7 h-7 rounded-full bg-red-900/60 border border-red-400/30 flex items-center justify-center shrink-0 mt-0.5">
        <AlertCircle className="w-3.5 h-3.5 text-red-400" />
      </div>
      <div className="px-4 py-2.5 rounded-2xl rounded-tl-sm bg-red-950/50 border border-red-500/20 text-red-300 text-sm max-w-[75%]">
        {msg.content}
      </div>
    </div>
  );
}

// ── Flow Panel ────────────────────────────────────────────────────────────

function FlowPanel({ flow, paying }: { flow: FlowState; paying: boolean }) {
  const allDone = STEP_DEFS.every((s) => flow[s.id].status === "done");

  return (
    <div className="bg-transparent rounded-xl border border-pink-200/30 p-4 h-full overflow-y-auto">
      <p className="text-xs font-medium text-zinc-400 uppercase tracking-wide mb-4">
        Payment Flow — {paying ? "Live" : allDone ? "Complete" : "Pending"}
      </p>
      <div className="space-y-2">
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
  );
}

// ── Main Component ────────────────────────────────────────────────────────

export default function AgentCallUI() {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "agent",
      kind: "text",
      content:
        "Hi! I'm your AI agent. Ask me anything — weather, exchange rates, jokes, news, and more. I'll figure out which API to call and handle the payment automatically.",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [paying, setPaying] = useState(false);
  const [selectedLLM, setSelectedLLM] = useState("gemini-2.5-flash");
  const [flow, setFlow] = useState<FlowState>(initialFlowState());

  // Track the pending confirmation so we can act on it
  const pendingConfirmRef = useRef<{
    apiPath: string;
    apiName: string;
    apiIcon: string;
    price: string;
    msgId: string;
  } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const DEMO_PRIVATE_KEY = process.env.NEXT_PUBLIC_DEMO_PRIVATE_KEY;
  const DEMO_ACCOUNT_ID = process.env.NEXT_PUBLIC_DEMO_BUYER_ACCOUNT_ID;
  const DEMO_AGENT_ID = process.env.NEXT_PUBLIC_DEMO_AGENT_ID ?? null;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, thinking]);

  useEffect(() => {
    if (!inputRef.current) return;
    inputRef.current.style.height = "auto";
    inputRef.current.style.height = `${Math.min(inputRef.current.scrollHeight, 160)}px`;
  }, [input]);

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

  // ── Send message → interpret ──────────────────────────────────────────

  const handleSend = async () => {
    const text = input.trim();
    if (!text || thinking || paying) return;

    const llmConfig = AVAILABLE_LLMS.find((l) => l.id === selectedLLM);
    if (llmConfig && !llmConfig.enabled) {
      alert("This LLM is not yet available. Please select another.");
      return;
    }

    const userMsg: TextMessage = {
      id: uid(),
      role: "user",
      kind: "text",
      content: text,
      timestamp: new Date(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setThinking(true);

    try {
      const res = await fetch("/api/demo/interpret", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, llm: selectedLLM }),
      });

      const data = await res.json();

      if (!res.ok) throw new Error(data.error || "Interpretation failed");

      if (!data.shouldCallAPI || !data.apiPath) {
        // Conversational reply
        const agentMsg: TextMessage = {
          id: uid(),
          role: "agent",
          kind: "text",
          content:
            data.conversationalResponse ||
            "I'm not sure which API would help with that. Try asking about weather, exchange rates, jokes, news, or tech topics!",
          timestamp: new Date(),
          llmUsed: data.llmUsed,
        };
        setMessages((prev) => [...prev, agentMsg]);
      } else {
        // API detected — show confirmation card
        const confirmMsg: ConfirmationMessage = {
          id: uid(),
          role: "agent",
          kind: "confirmation",
          apiName: data.apiName,
          apiIcon: data.apiIcon,
          apiPath: data.apiPath,
          apiDescription: data.apiDescription,
          price: data.price,
          priceToken: data.priceToken,
          timestamp: new Date(),
          llmUsed: data.llmUsed,
        };
        pendingConfirmRef.current = {
          apiPath: data.apiPath,
          apiName: data.apiName,
          apiIcon: data.apiIcon,
          price: data.price,
          msgId: confirmMsg.id,
        };
        setMessages((prev) => [...prev, confirmMsg]);
      }
    } catch (err: any) {
      const errorMsg: ErrorMessage = {
        id: uid(),
        role: "agent",
        kind: "error",
        content:
          err.message ||
          "Something went wrong while interpreting your request.",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setThinking(false);
    }
  };

  // ── Confirm payment ───────────────────────────────────────────────────

  const handleConfirm = async (confirmMsgId: string) => {
    const pending = pendingConfirmRef.current;
    if (!pending || pending.msgId !== confirmMsgId) return;

    if (!DEMO_PRIVATE_KEY || !DEMO_ACCOUNT_ID) {
      const errorMsg: ErrorMessage = {
        id: uid(),
        role: "agent",
        kind: "error",
        content:
          "Demo credentials are not configured. Please set NEXT_PUBLIC_DEMO_PRIVATE_KEY and NEXT_PUBLIC_DEMO_BUYER_ACCOUNT_ID in .env.local.",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMsg]);
      return;
    }

    // Replace confirmation card with a "paying" text bubble
    setMessages((prev) =>
      prev.map((m) =>
        m.id === confirmMsgId
          ? ({
              id: m.id,
              role: "agent",
              kind: "text",
              content: `Payment confirmed! Calling ${pending.apiIcon} ${pending.apiName} now…`,
              timestamp: new Date(),
            } as TextMessage)
          : m,
      ),
    );

    pendingConfirmRef.current = null;
    setPaying(true);
    setFlow(initialFlowState());

    const API_URL = `${window.location.origin}${pending.apiPath}`;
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

      const resultMsg: ResultMessage = {
        id: uid(),
        role: "agent",
        kind: "result",
        apiName: pending.apiName,
        apiIcon: pending.apiIcon,
        txHash: res.paymentInfo?.transactionHash,
        totalMs,
        data: res.data,
        amountPaid: pending.price,
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, resultMsg]);
      // hcs_attestation step is driven by the FeedbackWidget — stays pending here
    } catch (err: any) {
      // Mark the active flow step as error
      setFlow((prev) => {
        const next = { ...prev };
        const activeId = STEP_DEFS.find(
          (s) => next[s.id].status === "active",
        )?.id;
        if (activeId) next[activeId] = { status: "error", detail: err.message };
        return next;
      });

      const errorMsg: ErrorMessage = {
        id: uid(),
        role: "agent",
        kind: "error",
        content: err.message || "Payment or API call failed. Please try again.",
        timestamp: new Date(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setPaying(false);
    }
  };

  // ── Cancel confirmation ───────────────────────────────────────────────

  const handleCancel = (confirmMsgId: string) => {
    pendingConfirmRef.current = null;
    setMessages((prev) =>
      prev.map((m) =>
        m.id === confirmMsgId
          ? ({
              id: m.id,
              role: "agent",
              kind: "text",
              content: "Payment cancelled. Feel free to ask something else!",
              timestamp: new Date(),
            } as TextMessage)
          : m,
      ),
    );
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const reset = () => {
    setFlow(initialFlowState());
    setMessages([
      {
        id: "welcome",
        role: "agent",
        kind: "text",
        content:
          "Hi! I'm your AI agent. Ask me anything — weather, exchange rates, jokes, news, and more. I'll figure out which API to call and handle the payment automatically.",
        timestamp: new Date(),
      },
    ]);
  };

  const isLocked = thinking || paying;

  const [HCSloading, setHCSLoading] = useState(false);
  const [HCSerror, setHCSError] = useState<string | null>(null);
  const [HCSdata, setHCSData] = useState<AuditResponse | null>(null);

  // HCSLiveTrustFeed
  const fetchHCSLiveTrustFeed = () => {
    const agentId = DEMO_AGENT_ID;
    if (!agentId) return;

    setHCSLoading(true);
    setHCSError(null);

    fetch(`/api/erc8004/reputation/audit?agentId=${encodeURIComponent(agentId)}`)
      .then((r) => r.json())
      .then((json: AuditResponse) => {
        if (json.success) {
          setHCSData(json);
        } else {
          setHCSError(json.error || "Audit failed");
        }
      })
      .catch(() => setHCSError("Failed to fetch HCS feed"))
      .finally(() => setHCSLoading(false));
  };

  useEffect(() => {
    fetchHCSLiveTrustFeed();
  }, [DEMO_AGENT_ID]);

  return (
    <div className="max-w-7xl bg-transparent">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-semibold text-pink-200">Agentic Call</h2>
        <div className="flex items-center gap-2">
          <LLMSelector
            value={selectedLLM}
            onChange={setSelectedLLM}
            disabled={isLocked}
          />
          <button
            onClick={reset}
            disabled={isLocked}
            title="Reset conversation"
            className="p-1.5 rounded-lg border border-zinc-700 text-zinc-400 hover:text-pink-300 hover:border-pink-400/40 transition-colors disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-col lg:grid lg:grid-cols-12 gap-4">
        {/* ── Chat panel ── */}
        <div
          className="flex flex-col rounded-xl border border-pink-200/20 overflow-hidden bg-transparent lg:col-span-6"
          style={{ height: 600 }}
        >
          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((msg) => {
              if (msg.role === "user")
                return <UserBubble key={msg.id} msg={msg as TextMessage} />;
              if (msg.kind === "text")
                return (
                  <AgentTextBubble key={msg.id} msg={msg as TextMessage} />
                );
              if (msg.kind === "confirmation")
                return (
                  <ConfirmationCard
                    key={msg.id}
                    msg={msg as ConfirmationMessage}
                    onConfirm={() => handleConfirm(msg.id)}
                    onCancel={() => handleCancel(msg.id)}
                    disabled={isLocked}
                  />
                );
              if (msg.kind === "result")
                return (
                  <div key={msg.id} className="space-y-2">
                    <ResultCard msg={msg as ResultMessage} />
                    <div className="ml-9">
                      <FeedbackWidget
                        agentId={DEMO_AGENT_ID}
                        txHash={(msg as ResultMessage).txHash}
                        clientAddress={DEMO_ACCOUNT_ID}
                        onAttested={() => {
                          console.log("Attestation submitted");
                          fetchHCSLiveTrustFeed();
                        }}
                        applyStep={applyStep}
                      />
                    </div>
                  </div>
                );
              if (msg.kind === "error")
                return <ErrorBubble key={msg.id} msg={msg as ErrorMessage} />;
              return null;
            })}
            {thinking && <ThinkingBubble />}
            <div ref={messagesEndRef} />
          </div>

          {/* Input */}
          <div className="border-t border-pink-200/20 p-3 bg-zinc-900/30">
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isLocked}
                rows={1}
                style={{ outline: "none", overflow: "hidden" }}
                placeholder={`Ask anything… e.g. "What's the weather like?" or "Tell me a joke"`}
                className="flex-1 resize-none bg-zinc-800/60 border border-pink-200/20 rounded-xl px-4 py-2.5 text-sm text-white placeholder-zinc-500 outline-none transition-colors disabled:opacity-40 max-h-40"
              />
              <button
                onClick={handleSend}
                disabled={isLocked || !input.trim()}
                className="shrink-0 w-10 h-10 flex items-center justify-center bg-pink-500 hover:bg-pink-600 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl transition-colors"
              >
                {thinking ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
            <p className="text-xs text-zinc-500 mt-1.5 px-1">
              Enter to send · Shift+Enter for new line
            </p>
          </div>
        </div>

        {/* ── Flow panel ── */}
        <div className="lg:col-span-3 h-[600px]">
          <FlowPanel flow={flow} paying={paying} />
        </div>

        {/* ── Hedera Service Hub panels ── */}
        <div className="lg:col-span-3 flex flex-col gap-3 h-[600px] overflow-y-auto">
          <HTSIdentityPassport agentId={DEMO_AGENT_ID} />
          <HCSLiveTrustFeed
            agentId={DEMO_AGENT_ID}
            data={HCSdata}
            loading={HCSloading}
            error={HCSerror}
          />
        </div>
      </div>

      {/* Helper hint when demo keys are missing */}
      {(!DEMO_PRIVATE_KEY || !DEMO_ACCOUNT_ID) && (
        <div className="mt-3 flex items-center gap-2 text-xs text-amber-300 bg-amber-900/20 border border-amber-500/20 rounded-lg px-3 py-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          Demo credentials missing — set{" "}
          <code className="font-mono mx-1">NEXT_PUBLIC_DEMO_PRIVATE_KEY</code>
          {" "}and{" "}
          <code className="font-mono mx-1">NEXT_PUBLIC_DEMO_BUYER_ACCOUNT_ID</code>
          {" "}in .env.local to enable payments.
          {!DEMO_AGENT_ID && (
            <span className="ml-2">
              Also set{" "}
              <code className="font-mono mx-1">NEXT_PUBLIC_DEMO_AGENT_ID</code>
              {" "}for HTS/HCS panels.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
