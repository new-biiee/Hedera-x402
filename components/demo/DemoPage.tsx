"use client";
import { useState, useCallback } from "react";
import {
  CheckCircle,
  XCircle,
  Loader2,
  RotateCcw,
  ExternalLink,
  ArrowDown,
  Monitor,
  Server,
  Cpu,
} from "lucide-react";
import { x402axios } from "../../lib/x402-axios";
import type { FlowStep, FlowStepId } from "../../lib/x402-axios";
import { STEP_DEFS, FlowState } from "./DemoInterface";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import APICallUI from "./APICallUI";
import AgentCallUI from "./AgentCallUI";
import styles from "./index.module.css";

function initialFlowState(): FlowState {
  const state: Partial<FlowState> = {};
  STEP_DEFS.forEach((s) => {
    state[s.id] = { status: "pending" };
  });
  return state as FlowState;
}

export default function DemoPage() {
  const [loading, setLoading] = useState(false);
  const [flow, setFlow] = useState<FlowState>(initialFlowState());
  const [result, setResult] = useState<{
    weatherData?: any;
    txHash?: string;
    error?: string;
    totalMs?: number;
  } | null>(null);

  const DEMO_PRIVATE_KEY = process.env.NEXT_PUBLIC_DEMO_PRIVATE_KEY;
  const DEMO_ACCOUNT_ID = process.env.NEXT_PUBLIC_DEMO_BUYER_ACCOUNT_ID;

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
    if (!DEMO_PRIVATE_KEY || !DEMO_ACCOUNT_ID) {
      setResult({
        error:
          "NEXT_PUBLIC_DEMO_PRIVATE_KEY or NEXT_PUBLIC_DEMO_BUYER_ACCOUNT_ID is not set in .env.local",
      });
      return;
    }

    setLoading(true);
    setResult(null);
    setFlow(initialFlowState());

    const API_URL = `${window.location.origin}/api/protected/weather`;
    const t0 = performance.now();

    try {
      const res = await x402axios.get(API_URL, {
        privateKey: DEMO_PRIVATE_KEY,
        accountId: DEMO_ACCOUNT_ID,
        preferToken: false,
        onStep: applyStep,
      });

      const totalMs = Math.round(performance.now() - t0);

      setResult({
        weatherData: res.data,
        txHash: res.paymentInfo?.transactionHash,
        totalMs,
      });
    } catch (err: any) {
      setFlow((prev) => {
        const next = { ...prev };
        const activeId = STEP_DEFS.find(
          (s) => next[s.id].status === "active",
        )?.id;
        if (activeId) {
          next[activeId] = { status: "error", detail: err.message };
        }
        return next;
      });
      setResult({ error: err.message || String(err) });
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setFlow(initialFlowState());
    setResult(null);
  };

  const network =
    process.env.NEXT_PUBLIC_HEDERA_NETWORK === "hedera-mainnet"
      ? "mainnet"
      : "testnet";

  const allDone = STEP_DEFS.every((s) => flow[s.id].status === "done");

  return (
    <div className={`min-h-screen ${styles["header_main_bg"]} py-12 w-full`}>
      <div className="max-w-7xl mx-auto px-4">
        <div className="text-left mb-8">
          <h1
            className="text-5xl font-bold mb-3"
            style={{ fontFamily: 'Impact, "Arial Black", sans-serif' }}
          >
            x402 Payment Protocol Demo
          </h1>
          <p className="text-pink-200 text-xl">HTTP 402 on Hedera Blockchain</p>
        </div>
        <div>
          <Tabs defaultValue="api" className="w-full">
            <TabsList className={`mb-8 rounded-xl ${styles["hedear_tabs"]}`}>
              <TabsTrigger
                value="api"
                className="text-pink-200 data-[state=active]:bg-pink-600/80 data-[state=active]:text-white"
              >
                API Direct Call
              </TabsTrigger>
              <TabsTrigger
                value="agent"
                className="text-pink-200 data-[state=active]:bg-pink-600/80 data-[state=active]:text-white"
              >
                Agentic Call
              </TabsTrigger>
            </TabsList>
            <TabsContent value="api">
              <APICallUI />
            </TabsContent>
            <TabsContent value="agent">
              <AgentCallUI />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}
