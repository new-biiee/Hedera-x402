/**
 * x402 Payment Middleware for Hedera
 * Following the x402 protocol specification adapted for Hedera HBAR payments.
 */

import { NextRequest, NextResponse } from "next/server";
import type { RouteConfig, FacilitatorConfig } from "./x402-types";
import type {
  PaymentRequiredResponse,
  PaymentRequirements,
  PaymentPayload,
  VerifyRequest,
  VerifyResponse,
  SettleRequest,
  SettleResponse,
} from "./x402-protocol-types";
import {
  X402_VERSION,
  HEDERA_SCHEME,
  HEDERA_TESTNET,
  HEDERA_MAINNET,
} from "./x402-protocol-types";

export function paymentMiddleware(
  recipientAddress: string,
  routes: Record<string, RouteConfig>,
  facilitatorConfig: FacilitatorConfig
) {
  return async function middleware(request: NextRequest) {
    const pathname = request.nextUrl.pathname;
    console.log("\n[Middleware] Intercepting request:", pathname);

    const routeConfig = routes[pathname];
    if (!routeConfig) {
      return NextResponse.next();
    }

    const paymentHeader = request.headers.get("X-PAYMENT");

    // Normalise the network identifier to "hedera-*" form
    const routeNetwork = routeConfig.network!;
    const network =
      routeNetwork === "mainnet"
        ? HEDERA_MAINNET
        : routeNetwork === "testnet"
        ? HEDERA_TESTNET
        : routeNetwork.startsWith("hedera-")
        ? routeNetwork
        : `hedera-${routeNetwork}`;

    const facilitatorUrl = facilitatorConfig.url;

    if (!recipientAddress) {
      return NextResponse.json(
        { error: "Server configuration error: Payment recipient not configured" },
        { status: 500 }
      );
    }

    // Determine if this route uses sponsored transactions (facilitator pays gas fee).
    const sponsoredEnabled = process.env.SPONSORED_TRANSACTIONS_ENABLED === "true";
    const isSponsored = sponsoredEnabled && routeConfig.sponsored === true;
    const sponsorAccountId = isSponsored
      ? process.env.HEDERA_OPERATOR_ID
      : undefined;

    const hbarExtra: Record<string, unknown> = { asset: "HBAR" };
    if (sponsorAccountId) hbarExtra.sponsorAccountId = sponsorAccountId;

    const hbarRequirements: PaymentRequirements = {
      scheme: HEDERA_SCHEME,
      network,
      maxAmountRequired: routeConfig.price,
      resource: request.url,
      description: routeConfig.config?.description!,
      mimeType: routeConfig.config?.mimeType!,
      outputSchema: routeConfig.config?.outputSchema!,
      payTo: recipientAddress,
      maxTimeoutSeconds: routeConfig.config?.maxTimeoutSeconds!,
      extra: hbarExtra,
    };

    // Build the accepts array — include USDC entry when configured
    const accepts: PaymentRequirements[] = [hbarRequirements];

    const paymentTokenId = process.env.PAYMENT_TOKEN_ID;
    const paymentTokenSymbol = process.env.PAYMENT_TOKEN_SYMBOL || "USDC";

    if (paymentTokenId && routeConfig.priceToken) {
      const tokenExtra: Record<string, unknown> = {
        asset: paymentTokenSymbol,
        tokenId: paymentTokenId,
        decimals: parseInt(process.env.PAYMENT_TOKEN_DECIMALS || "6", 10),
      };
      if (sponsorAccountId) tokenExtra.sponsorAccountId = sponsorAccountId;

      accepts.push({
        ...hbarRequirements,
        maxAmountRequired: routeConfig.priceToken,
        extra: tokenExtra,
      });
    }

    // Use the first (HBAR) entry as the canonical payment requirements for verify/settle
    const paymentRequirements = hbarRequirements;

    if (!paymentHeader) {
      console.log("[Middleware] No payment header — returning 402");
      return NextResponse.json(
        {
          x402Version: X402_VERSION,
          accepts,
        },
        { status: 402 }
      );
    }

    // Parse the X-PAYMENT header (plain JSON — no base64 wrapper)
    let paymentPayload: PaymentPayload;
    try {
      paymentPayload = JSON.parse(paymentHeader);
    } catch {
      return NextResponse.json(
        { error: "Invalid X-PAYMENT header format" },
        { status: 400 }
      );
    }

    try {
      // Step 1 — Verify
      console.log("[Middleware] Calling facilitator /verify...");
      const verifyRequest: VerifyRequest = {
        x402Version: X402_VERSION,
        paymentHeader,
        paymentRequirements,
      };

      const verifyResponse = await fetch(`${facilitatorUrl}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(verifyRequest),
      });

      const verification = (await verifyResponse.json()) as VerifyResponse;
      console.log("[Middleware] Verify result:", verification.isValid, verification.invalidReason);

      if (!verification.isValid) {
        return NextResponse.json(
          {
            error: "Payment verification failed",
            message: verification.invalidReason,
          },
          { status: 403 }
        );
      }

      // Step 2 — Settle (with 5-second timeout)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      try {
        console.log("[Middleware] Calling facilitator /settle...");
        const settleRequest: SettleRequest = {
          x402Version: X402_VERSION,
          paymentHeader,
          paymentRequirements,
        };

        const settleResponse = await fetch(`${facilitatorUrl}/settle`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(settleRequest),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        const settlement = (await settleResponse.json()) as SettleResponse;
        console.log("[Middleware] Settle result:", settlement.success, settlement.txHash);

        if (!settlement.success) {
          return NextResponse.json(
            {
              error: "Payment settlement failed",
              message: settlement.error,
            },
            { status: 402 }
          );
        }

        const response = await NextResponse.next();
        const responseHeaders = new Headers(response.headers);
        responseHeaders.set(
          "X-Payment-Response",
          Buffer.from(JSON.stringify({ settlement })).toString("base64")
        );

        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers: responseHeaders,
        });
      } catch (fetchError: any) {
        clearTimeout(timeoutId);
        if (fetchError.name === "AbortError") {
          return NextResponse.json({ error: "Settlement timeout" }, { status: 408 });
        }
        throw fetchError;
      }
    } catch (error) {
      return NextResponse.json(
        {
          error: "Payment processing failed",
          message: error instanceof Error ? error.message : String(error),
        },
        { status: 500 }
      );
    }
  };
}
