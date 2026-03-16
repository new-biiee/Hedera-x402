/**
 * POST /api/facilitator/verify
 *
 * Verifies a Hedera HBAR payment before settlement.
 *
 * Verification steps:
 *  1. Deserialise the TransferTransaction from the X-PAYMENT hex payload
 *  2. Extract the HBAR transfers and validate recipient + amount
 *  3. Check sender's live balance via the Hedera mirror node
 */

import { NextRequest, NextResponse } from "next/server";
import { Transaction, TransferTransaction, AccountId, Hbar } from "@hashgraph/sdk";
import type { VerifyRequest, VerifyResponse, PaymentPayload } from "@/lib/x402-protocol-types";
import {
  X402_VERSION,
  HEDERA_SCHEME,
} from "@/lib/x402-protocol-types";
import { getMirrorNodeBalance, normaliseNetwork, MIRROR_BASE } from "@/lib/hedera-utils";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  console.log("\n[Facilitator Verify] Starting Hedera payment verification...");

  try {
    const body: VerifyRequest = await request.json();
    const { x402Version, paymentHeader, paymentRequirements } = body;

    // ── Basic validation ──────────────────────────────────────────────────
    if (x402Version !== X402_VERSION) {
      return NextResponse.json({
        isValid: false,
        invalidReason: `Unsupported x402 version: ${x402Version}`,
      } satisfies VerifyResponse);
    }

    if (!paymentHeader || !paymentRequirements) {
      return NextResponse.json(
        { isValid: false, invalidReason: "Missing required fields" } satisfies VerifyResponse,
        { status: 400 }
      );
    }

    if (paymentRequirements.scheme !== HEDERA_SCHEME) {
      return NextResponse.json({
        isValid: false,
        invalidReason: `Unsupported scheme: ${paymentRequirements.scheme}`,
      } satisfies VerifyResponse);
    }

    const network = paymentRequirements.network;
    if (!network || !network.startsWith("hedera-")) {
      return NextResponse.json({
        isValid: false,
        invalidReason: `Invalid Hedera network: ${network}. Expected "hedera-testnet" or "hedera-mainnet".`,
      } satisfies VerifyResponse);
    }

    console.log("[Verify] Basic validation passed. Network:", network);

    // ── Parse payment header ──────────────────────────────────────────────
    let paymentPayload: PaymentPayload;
    try {
      paymentPayload = JSON.parse(paymentHeader);
    } catch {
      return NextResponse.json({
        isValid: false,
        invalidReason: "Invalid payment header encoding — expected JSON",
      } satisfies VerifyResponse);
    }

    if (
      paymentPayload.scheme !== paymentRequirements.scheme ||
      paymentPayload.network !== paymentRequirements.network
    ) {
      return NextResponse.json({
        isValid: false,
        invalidReason: "Scheme or network mismatch between payload and requirements",
      } satisfies VerifyResponse);
    }

    const txHex = paymentPayload.payload?.transaction;
    if (!txHex) {
      return NextResponse.json({
        isValid: false,
        invalidReason: "Missing transaction in payment payload",
      } satisfies VerifyResponse);
    }

    // ── Deserialise the Hedera transaction ────────────────────────────────
    console.log("[Verify] Deserialising Hedera transaction...");
    let tx: Transaction;
    try {
      const txBytes = Buffer.from(txHex, "hex");
      tx = Transaction.fromBytes(txBytes);
    } catch (err: any) {
      return NextResponse.json({
        isValid: false,
        invalidReason: `Failed to deserialise transaction: ${err.message}`,
      } satisfies VerifyResponse);
    }

    // ── Validate it is a TransferTransaction ─────────────────────────────
    if (!(tx instanceof TransferTransaction)) {
      return NextResponse.json({
        isValid: false,
        invalidReason: "Transaction must be a TransferTransaction",
      } satisfies VerifyResponse);
    }

    const transferTx = tx as TransferTransaction;

    // ── Extract payer from TransactionId ─────────────────────────────────
    const txId = transferTx.transactionId;
    if (!txId?.accountId) {
      return NextResponse.json({
        isValid: false,
        invalidReason: "Transaction has no valid transactionId / sender",
      } satisfies VerifyResponse);
    }

    // Detect sponsored transactions: when the facilitator operator account is
    // the TransactionId payer, it will cover the network gas fee.
    const txPayerAccountId = txId.accountId.toString();
    const operatorId = process.env.HEDERA_OPERATOR_ID;
    const isSponsored =
      Boolean(operatorId) &&
      txPayerAccountId === AccountId.fromString(operatorId!).toString();

    // In a sponsored tx the txId payer is the facilitator, not the fund source.
    // We still use txPayerAccountId for logging; balance checks use the actual
    // negative-transfer account derived below.
    const senderAccountId = txPayerAccountId;
    console.log(
      "[Verify] TransactionId payer:", senderAccountId,
      isSponsored ? "(facilitator — sponsored tx)" : "(sender)"
    );

    const expectedRecipient = paymentRequirements.payTo;
    const expectedAmount = BigInt(paymentRequirements.maxAmountRequired);

    // ── Detect token vs HBAR payment ─────────────────────────────────────
    // Token payment: payload.tokenId is set by x402-axios for USDC/HTS payments
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const payloadTokenId: string | undefined = (paymentPayload.payload as any)?.tokenId;

    if (payloadTokenId) {
      // ── Token transfer validation ──────────────────────────────────────
      console.log("[Verify] Validating HTS token transfer, tokenId:", payloadTokenId);

      const tokenTransfers = transferTx.tokenTransfers;
      if (!tokenTransfers || tokenTransfers.size === 0) {
        return NextResponse.json({
          isValid: false,
          invalidReason: "Payment declares token transfer but TransferTransaction has no token transfers",
        } satisfies VerifyResponse);
      }

      let tokenRecipientFound = false;
      let tokenAmountReceived = BigInt(0);

      for (const [tokenId, accountMap] of tokenTransfers) {
        if (tokenId.toString() !== payloadTokenId) continue;
        for (const [accountId, amount] of accountMap) {
          const amountNum = Number(amount.toString());
          if (amountNum > 0) {
            if (
              AccountId.fromString(accountId.toString()).toString() ===
              AccountId.fromString(expectedRecipient).toString()
            ) {
              tokenRecipientFound = true;
              tokenAmountReceived = BigInt(amount.toString());
            }
          }
        }
      }

      // Find the actual token fund-sender (negative side) for balance / self-pay checks.
      let tokenSenderAccountId = senderAccountId;
      for (const [tid, accountMap] of tokenTransfers) {
        if (tid.toString() !== payloadTokenId) continue;
        for (const [accountId, amount] of accountMap) {
          if (Number(amount.toString()) < 0) {
            tokenSenderAccountId = accountId.toString();
            break;
          }
        }
      }

      if (!tokenRecipientFound) {
        // Self-payment edge case: sender and recipient are the same account.
        // The SDK aggregates ±token amounts to 0, so no positive entry appears.
        const isSelfPayment =
          AccountId.fromString(tokenSenderAccountId).toString() ===
          AccountId.fromString(expectedRecipient).toString();

        if (isSelfPayment) {
          tokenRecipientFound = true;
          tokenAmountReceived = expectedAmount;
          console.log("[Verify] Token self-payment detected (sender == recipient). Treating as valid.");
        } else {
          return NextResponse.json({
            isValid: false,
            invalidReason: `Token recipient mismatch. Expected ${expectedRecipient} to receive token ${payloadTokenId}.`,
          } satisfies VerifyResponse);
        }
      }

      if (tokenAmountReceived !== expectedAmount) {
        return NextResponse.json({
          isValid: false,
          invalidReason: `Token amount mismatch. Expected ${expectedAmount}, got ${tokenAmountReceived}.`,
        } satisfies VerifyResponse);
      }

      // When sponsored, the facilitator pays gas — skip the sender HBAR fee check.
      if (!isSponsored) {
        const { balanceTinybars, exists } = await getMirrorNodeBalance(tokenSenderAccountId, network);
        if (!exists) {
          return NextResponse.json({
            isValid: false,
            invalidReason: `Sender account ${tokenSenderAccountId} not found on ${network}`,
          } satisfies VerifyResponse);
        }

        const minFee = BigInt(5_000_000); // ~0.05 HBAR for network fees
        if (BigInt(balanceTinybars) < minFee) {
          return NextResponse.json({
            isValid: false,
            invalidReason: `Insufficient HBAR for network fees. Available: ${balanceTinybars} tinybars, minimum: ${minFee}`,
          } satisfies VerifyResponse);
        }
      } else {
        console.log("[Verify] Sponsored — skipping sender HBAR fee check (facilitator covers gas).");
      }

      // Verify sender holds sufficient token balance via mirror node.
      const mirrorBase = MIRROR_BASE[normaliseNetwork(network)] ?? MIRROR_BASE["hedera-testnet"];
      const tokenBalRes = await fetch(
        `${mirrorBase}/api/v1/accounts/${tokenSenderAccountId}/tokens?token.id=${payloadTokenId}`,
        { headers: { Accept: "application/json" } }
      );
      if (tokenBalRes.ok) {
        const tokenBalData = await tokenBalRes.json();
        const tokenEntry = tokenBalData.tokens?.find(
          (t: any) => t.token_id === payloadTokenId
        );
        const senderTokenBalance = BigInt(tokenEntry?.balance ?? "0");
        if (senderTokenBalance < expectedAmount) {
          return NextResponse.json({
            isValid: false,
            invalidReason: `Insufficient token balance. Available: ${senderTokenBalance}, Required: ${expectedAmount}`,
          } satisfies VerifyResponse);
        }
      }

      console.log("[Verify] Token transfer recipient and amount validated.");
    } else {
      // ── HBAR transfer validation ───────────────────────────────────────
      const transfers = transferTx.hbarTransfers;
      if (!transfers || transfers.size === 0) {
        return NextResponse.json({
          isValid: false,
          invalidReason: "TransferTransaction has no HBAR transfers",
        } satisfies VerifyResponse);
      }

      let recipientFound = false;
      let amountReceived = BigInt(0);

      for (const [accountId, hbar] of transfers) {
        const tinybars = hbar.toTinybars();
        if (Number(tinybars.toString()) > 0) {
          const recipientStr = accountId.toString();
          if (
            AccountId.fromString(recipientStr).toString() ===
            AccountId.fromString(expectedRecipient).toString()
          ) {
            recipientFound = true;
            amountReceived = BigInt(tinybars.toString());
          }
        }
      }

      if (!recipientFound) {
        // Self-payment edge case: when sender and recipient are the SAME account
        // (common in demos where one account plays all roles), the Hedera SDK's
        // hbarTransfers Map aggregates the ±amounts to a net of 0 for that account,
        // so no positive entry appears in the loop above.
        // Detect this by finding the actual fund-sender (account with a negative
        // transfer, or fall back to the txId payer) and comparing it to the
        // expected recipient.
        const actualSender = (() => {
          for (const [acctId, hbar] of transfers) {
            if (Number(hbar.toTinybars().toString()) < 0) return acctId.toString();
          }
          // All ±transfers cancelled to 0 in the map — fall back to txId payer.
          return senderAccountId;
        })();

        const isSelfPayment =
          AccountId.fromString(actualSender).toString() ===
          AccountId.fromString(expectedRecipient).toString();

        if (isSelfPayment) {
          // Valid self-payment: trust the server-defined expected amount.
          recipientFound = true;
          amountReceived = expectedAmount;
          console.log("[Verify] Self-payment detected (sender == recipient). Treating as valid.");
        } else {
          return NextResponse.json({
            isValid: false,
            invalidReason: `Recipient mismatch. Expected ${expectedRecipient}.`,
          } satisfies VerifyResponse);
        }
      }

      if (amountReceived !== expectedAmount) {
        return NextResponse.json({
          isValid: false,
          invalidReason: `Amount mismatch. Expected ${expectedAmount} tinybars, got ${amountReceived} tinybars.`,
        } satisfies VerifyResponse);
      }

      console.log("[Verify] HBAR recipient and amount validated.");

      // ── Balance check via mirror node ──────────────────────────────────
      // For sponsored txs, txId payer is the facilitator — find the actual
      // fund-sender (the account with a negative HBAR transfer) for balance checks.
      let hbarSenderAccountId = senderAccountId;
      if (isSponsored) {
        for (const [accountId, hbar] of transfers) {
          if (Number(hbar.toTinybars().toString()) < 0) {
            hbarSenderAccountId = accountId.toString();
            break;
          }
        }
        console.log("[Verify] Actual HBAR fund-sender:", hbarSenderAccountId);
      }

      console.log("[Verify] Checking sender HBAR balance via mirror node...");
      const { balanceTinybars, exists } = await getMirrorNodeBalance(hbarSenderAccountId, network);

      if (!exists) {
        return NextResponse.json({
          isValid: false,
          invalidReason: `Sender account ${hbarSenderAccountId} not found on ${network}`,
        } satisfies VerifyResponse);
      }

      // Sponsored: facilitator covers gas — client only needs the API payment amount.
      const estimatedFee = BigInt(5_000_000);
      const totalRequired = isSponsored ? expectedAmount : expectedAmount + estimatedFee;

      if (BigInt(balanceTinybars) < totalRequired) {
        return NextResponse.json({
          isValid: false,
          invalidReason: isSponsored
            ? `Insufficient balance. Available: ${balanceTinybars} tinybars, Required: ${expectedAmount} tinybars (gas sponsored)`
            : `Insufficient balance. Available: ${balanceTinybars} tinybars, Required: ${totalRequired} tinybars`,
        } satisfies VerifyResponse);
      }

      if (isSponsored) {
        console.log("[Verify] Sponsored — gas fee covered by facilitator, client needs only API amount.");
      }
      console.log("[Verify] HBAR balance check passed.");
    }

    const verificationTime = Date.now() - startTime;
    console.log(`[Verify] All checks passed in ${verificationTime}ms`);

    const res = NextResponse.json({ isValid: true, invalidReason: null } satisfies VerifyResponse);
    res.headers.set("X-Verification-Time", verificationTime.toString());
    return res;
  } catch (error: any) {
    console.error("[Facilitator Verify] Unexpected error:", error);
    return NextResponse.json(
      { isValid: false, invalidReason: error.message ?? String(error) } satisfies VerifyResponse,
      { status: 500 }
    );
  }
}
