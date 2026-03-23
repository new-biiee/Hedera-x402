'use client';

import { Activity, Blocks, Bot, Clock3, ShieldCheck, Sparkles } from 'lucide-react';

export default function ComposerWaitlistPage() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#09030f] text-white">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-pink-700/10 blur-3xl" />
        <div className="absolute -right-16 top-20 h-72 w-72 rounded-full bg-fuchsia-500/15 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 h-64 w-64 rounded-full bg-rose-500/10 blur-3xl" />
      </div>

      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(236,72,153,0.15),transparent_55%)]" />

      <div className="relative mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-center px-4 py-10 sm:px-6">
        <div className="rounded-3xl border border-pink-400/25 bg-[#12071d]/80 p-6 shadow-[0_20px_80px_rgba(236,72,153,0.15)] backdrop-blur-xl sm:p-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-pink-300/30 bg-pink-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em] text-pink-200">
            <Clock3 className="h-3.5 w-3.5" />
            Coming Soon
          </div>

          <div className="mt-5 space-y-3">
            <h1 className="text-4xl font-black tracking-tight text-pink-100 sm:text-5xl">
              Launch Agent Coming Soon
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-zinc-300 sm:text-base">
              We are finalizing on-chain orchestration for autonomous agents, secure payment rails,
              and live settlement visibility on Hedera. The next Agent experience is being tuned for
              production-grade blockchain workflows.
            </p>
          </div>

          <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-2xl border border-pink-300/20 bg-zinc-500/10 p-4">
              <div className="mb-3 flex items-center gap-2 text-pink-200">
                <Blocks className="h-4 w-4" />
                <p className="text-xs font-semibold uppercase tracking-wide">On-Chain Execution</p>
              </div>
              <p className="text-sm text-zinc-300">Step-wise transaction flow with deterministic payment handling.</p>
            </div>

            <div className="rounded-2xl border border-pink-300/20 bg-zinc-500/10 p-4">
              <div className="mb-3 flex items-center gap-2 text-pink-200">
                <ShieldCheck className="h-4 w-4" />
                <p className="text-xs font-semibold uppercase tracking-wide">Trust Layer</p>
              </div>
              <p className="text-sm text-zinc-300">Facilitated verification with auditable settlement boundaries.</p>
            </div>

            <div className="rounded-2xl border border-pink-300/20 bg-zinc-500/10 p-4 sm:col-span-2 lg:col-span-1">
              <div className="mb-3 flex items-center gap-2 text-pink-200">
                <Bot className="h-4 w-4" />
                <p className="text-xs font-semibold uppercase tracking-wide">Agent Runtime</p>
              </div>
              <p className="text-sm text-zinc-300">Prompt-driven API composition with controlled model routing.</p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-pink-300/25 bg-pink-500/10 px-3 py-1.5 text-xs text-pink-100">
              <Activity className="h-3.5 w-3.5" />
              Protocol Stabilization In Progress
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-fuchsia-300/25 bg-fuchsia-500/10 px-3 py-1.5 text-xs text-fuchsia-100">
              <Sparkles className="h-3.5 w-3.5" />
              Blockchain-Native Agent UX
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
