import type { FlowStep, FlowStepId } from "../../lib/x402-axios";

export type FlowState = Record<FlowStepId, StepState>;

export interface StepDef {
  id: FlowStepId;
  label: string;
  description: string;
  lane: "client" | "server";
}

export const STEP_DEFS: StepDef[] = [
  {
    id: "hts_identity",
    label: "Fetch HTS Identity",
    description: "Query mirror node for the agent's NFT passport (ERC-8004)",
    lane: "client",
  },
  {
    id: "initial_request",
    label: "GET /api/protected/",
    description: "Client sends initial request — no payment header yet",
    lane: "client",
  },
  {
    id: "got_402",
    label: "402 Payment Required",
    description: "Server responds: payTo, amount, network, sponsorAccountId",
    lane: "server",
  },
  {
    id: "parsing_payment",
    label: "Parse payment requirements",
    description: "Extract recipient, amount in tinybars, sponsorship info",
    lane: "client",
  },
  {
    id: "building_tx",
    label: "Sign HTS Transfer",
    description:
      "Build USDC HTS TransferTransaction, sign with ECDSA private key",
    lane: "client",
  },
  {
    id: "retry_request",
    label: "GET + Payment header",
    description: "Retry with serialised signed transaction in header",
    lane: "client",
  },
  {
    id: "verifying",
    label: "Facilitator verifies payment",
    description: "Server decodes & validates the Hedera transaction on-chain",
    lane: "server",
  },
  {
    id: "settling",
    label: "Settle on Hedera blockchain",
    description: "Facilitator broadcasts transaction; Hedera finalises in ~3s",
    lane: "server",
  },
  {
    id: "success",
    label: "200 OK — Resource delivered",
    description: "Protected resource returned to the client",
    lane: "client",
  },
  {
    id: "hcs_attestation",
    label: "Submit HCS Attestation",
    description: "Send payment proof + score to the immutable reputation topic",
    lane: "client",
  },
];

export type StepStatus = "pending" | "active" | "done" | "error";

export interface StepState {
  status: StepStatus;
  detail?: string;
  elapsedMs?: number;
}

export const AVAILABLE_LLMS = [
  // GitHub Models (less token consuming)
  { id: "gpt-5-mini", name: "GPT-5 Mini", enabled: true },
  { id: "gpt-5-nano", name: "GPT-5 Nano", enabled: true },
  { id: "grok-3-mini", name: "Grok 3 Mini", enabled: true },
  { id: "gpt-4.1-mini", name: "GPT-4.1 Mini", enabled: true },
  { id: "gpt-4.1-nano", name: "GPT-4.1 Nano", enabled: true },
  { id: "phi-4-mini-reasoning", name: "Phi-4 Mini Reasoning", enabled: true },
  { id: "o4-mini", name: "O4 Mini", enabled: true },
  // Gemini Models
  { id: "gemini-2.5-flash", name: "Gemini 2.5 Flash", enabled: true },
  // Other
  { id: "claude-sonnet-4", name: "Claude Sonnet 4", enabled: false },
  { id: "keyword", name: "Keyword Matching (No LLM)", enabled: true },
];
