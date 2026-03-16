/**
 * POST /api/facilitator/settle
 *
 * Settles a Hedera HBAR payment by executing the pre-signed TransferTransaction
 * on the Hedera network. The facilitator routes the already-signed tx to a node;
 * the payer's account (embedded in the TransactionId) is debited.
 */

import { NextRequest, NextResponse } from "next/server";
import { Transaction, TransferTransaction } from "@hashgraph/sdk";
import type { SettleRequest, SettleResponse, PaymentPayload } from "@/lib/x402-protocol-types";
import { X402_VERSION, HEDERA_SCHEME } from "@/lib/x402-protocol-types";
import { getHederaClient } from "@/lib/hedera-utils";

export const dynamic = "force-dynamic";

// In-memory deduplication cache (5 minutes)
const submittedTransactions = new Map<string, { txId: string; timestamp: number; network: string }>();
const CACHE_TTL_MS = 300_000;

setInterval(() => {
  const now = Date.now();
  for (const [key, val] of submittedTransactions) {
    if (now - val.timestamp > CACHE_TTL_MS) submittedTransactions.delete(key);
  }
}, 60_000);

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  console.log("\n[Facilitator Settle] Starting Hedera payment settlement...");

  try {
    const body: SettleRequest = await request.json();
    const { x402Version, paymentHeader, paymentRequirements } = body;

    // ── Basic validation ──────────────────────────────────────────────────
    if (x402Version !== X402_VERSION) {
      return NextResponse.json({
        success: false,
        error: `Unsupported x402 version: ${x402Version}`,
        txHash: null,
        networkId: null,
      } satisfies SettleResponse);
    }

    if (!paymentHeader || !paymentRequirements) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing required fields",
          txHash: null,
          networkId: null,
        } satisfies SettleResponse,
        { status: 400 }
      );
    }

    if (paymentRequirements.scheme !== HEDERA_SCHEME) {
      return NextResponse.json({
        success: false,
        error: `Unsupported scheme: ${paymentRequirements.scheme}`,
        txHash: null,
        networkId: null,
      } satisfies SettleResponse);
    }

    const network = paymentRequirements.network;
    if (!network || !network.startsWith("hedera-")) {
      return NextResponse.json({
        success: false,
        error: `Invalid Hedera network: ${network}`,
        txHash: null,
        networkId: null,
      } satisfies SettleResponse);
    }

    // ── Parse payment payload ─────────────────────────────────────────────
    let paymentPayload: PaymentPayload;
    try {
      paymentPayload = JSON.parse(paymentHeader);
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid payment header — expected JSON",
          txHash: null,
          networkId: null,
        } satisfies SettleResponse,
        { status: 400 }
      );
    }

    const txHex = paymentPayload.payload?.transaction;
    if (!txHex) {
      return NextResponse.json({
        success: false,
        error: "Missing transaction in payment payload",
        txHash: null,
        networkId: null,
      } satisfies SettleResponse);
    }

    // ── Deduplication check ───────────────────────────────────────────────
    const cacheKey = `${txHex}:${network}`;
    const cached = submittedTransactions.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      console.log("[Settle] Cache hit — returning cached txId:", cached.txId);
      const res = NextResponse.json({
        success: true,
        error: null,
        txHash: cached.txId,
        networkId: cached.network,
      } satisfies SettleResponse);
      res.headers.set("X-Cached", "true");
      return res;
    }

    // ── Deserialise the Hedera transaction ────────────────────────────────
    console.log("[Settle] Deserialising transaction...");
    let tx: Transaction;
    try {
      tx = Transaction.fromBytes(Buffer.from(txHex, "hex"));
    } catch (err: any) {
      return NextResponse.json(
        {
          success: false,
          error: `Failed to deserialise transaction: ${err.message}`,
          txHash: null,
          networkId: null,
        } satisfies SettleResponse,
        { status: 400 }
      );
    }

    // ── Execute the pre-signed transaction ────────────────────────────────
    console.log("[Settle] Executing transaction on Hedera network...");
    const client = getHederaClient(network);

    let txId: string;
    try {
      const txResponse = await tx.execute(client);
      txId = txResponse.transactionId.toString();
      console.log("[Settle] Transaction submitted. TransactionId:", txId);

      // Wait for receipt asynchronously (non-blocking) and log result
      txResponse
        .getReceipt(client)
        .then((receipt) => {
          console.log("[Settle] Receipt status:", receipt.status.toString(), "TxId:", txId);
        })
        .catch((err) => {
          console.warn("[Settle] Receipt wait failed (tx may still have succeeded):", err.message);
        });
    } catch (submitError: any) {
      console.error("[Settle] Execution failed:", submitError);
      return NextResponse.json(
        {
          success: false,
          error: submitError.message ?? String(submitError),
          txHash: null,
          networkId: null,
        } satisfies SettleResponse,
        { status: 500 }
      );
    }

    // ── Cache and respond ─────────────────────────────────────────────────
    submittedTransactions.set(cacheKey, { txId, timestamp: Date.now(), network });

    const settlementTime = Date.now() - startTime;
    console.log(`[Settle] Settlement complete in ${settlementTime}ms. TxId: ${txId}`);

    const res = NextResponse.json({
      success: true,
      error: null,
      txHash: txId,
      networkId: network,
    } satisfies SettleResponse);
    res.headers.set("X-Settlement-Time", settlementTime.toString());
    return res;
  } catch (error: any) {
    console.error("[Facilitator Settle] Unexpected error:", error);

    if (
      error.message?.includes("DUPLICATE_TRANSACTION") ||
      error.message?.includes("already submitted")
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Transaction already submitted",
          txHash: null,
          networkId: null,
        } satisfies SettleResponse,
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: error.message ?? String(error),
        txHash: null,
        networkId: null,
      } satisfies SettleResponse,
      { status: 500 }
    );
  }
}
