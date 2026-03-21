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

import type { FlowStep, FlowStepId } from "../../lib/x402-axios";
import { StepDef, StepState, StepStatus } from "./DemoInterface";

function StatusIcon({ status }: { status: StepStatus }) {
  if (status === "active")
    return (
      <Loader2 className="w-5 h-5 animate-spin text-blue-500 flex-shrink-0" />
    );
  if (status === "done")
    return <CheckCircle className="w-5 h-5 text-emerald-500 flex-shrink-0" />;
  if (status === "error")
    return <XCircle className="w-5 h-5 text-red-500 flex-shrink-0" />;
  return (
    <div className="w-5 h-5 rounded-full border-2 border-zinc-300 flex-shrink-0" />
  );
}

function LaneIcon({ lane }: { lane: "client" | "server" }) {
  return lane === "client" ? (
    <Monitor className="w-3.5 h-3.5" />
  ) : (
    <Server className="w-3.5 h-3.5" />
  );
}

export default function StepCard({
  def,
  state,
  index,
}: {
  def: StepDef;
  state: StepState;
  index: number;
}) {
  const isActive = state.status === "active";
  const isDone = state.status === "done";
  const isError = state.status === "error";
  const isPending = state.status === "pending";

  return (
    <div
      className={[
        "rounded-xl border p-4 transition-all duration-300",
        isActive
          ? "border-blue-300 bg-blue-600/20 shadow-sm shadow-blue-100"
          : isDone
            ? "border-emerald-200 bg-emerald-600/10"
            : isError
              ? "border-red-200 bg-red-600/20"
              : "border-pink-200/30 bg-transparent",
      ].join(" ")}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5">
          <StatusIcon status={state.status} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={[
                "text-xs font-medium px-1.5 py-0.5 rounded flex items-center gap-1",
                def.lane === "client"
                  ? "bg-violet-100 text-violet-700"
                  : "bg-amber-100 text-amber-700",
              ].join(" ")}
            >
              <LaneIcon lane={def.lane} />
              {def.lane}
            </span>
            <span className="text-xs text-white-400">step {index + 1}</span>
            {state.elapsedMs !== undefined && isDone && (
              <span className="text-xs text-white-400 font-mono">
                +{state.elapsedMs}ms
              </span>
            )}
          </div>
          <p
            className={[
              "font-semibold text-sm mt-1",
              !isPending ? "text-white-400" : "text-zinc-100/60",
            ].join(" ")}
          >
            {def.label}
          </p>
          <p className="text-xs text-zinc-100/70 mt-0.5">{def.description}</p>
          {state.detail && (isDone || isError || isActive) && (
            <p
              className={[
                "text-xs font-mono mt-1.5 break-all",
                isError ? "text-red-400" : "text-white-600",
              ].join(" ")}
            >
              {state.detail}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
