/**
 * hedera-x402 - Next.js Middleware
 * 
 * Official x402 payment middleware for Next.js applications using Hedera HBAR.
 * Based on Coinbase x402 protocol: https://github.com/coinbase/x402
 * 
 * @example
 * ```typescript
 * // middleware.ts
 * import { paymentMiddleware } from 'hedera-x402/server';
 * 
 * export const middleware = paymentMiddleware(
 *   process.env.PAYMENT_RECIPIENT_ADDRESS!,
 *   {
 *     '/api/premium/weather': {
 *       price: '1000000', // 0.01 HBAR in tinybars
 *       network: 'hedera-testnet',
 *       config: {
 *         description: 'Premium weather data API',
 *       },
 *     },
 *   },
 *   {
 *     url: process.env.FACILITATOR_URL!,
 *   }
 * );
 * 
 * export const config = {
 *   matcher: ['/api/premium/:path*'],
 * };
 * ```
 */

import { NextRequest, NextResponse } from "next/server";
import type {
  PaymentRequiredResponse,
  PaymentRequirements,
  PaymentPayload,
  VerifyRequest,
  VerifyResponse,
  SettleRequest,
  SettleResponse,
  RouteConfig,
  FacilitatorConfig,
} from "../types";
import {
  X402_VERSION,
  HEDERA_SCHEME,
  HEDERA_TESTNET,
  HEDERA_MAINNET,
} from "../types";

/**
 * Creates x402 payment middleware for Next.js applications using Hedera HBAR.
 * 
 * @param recipientAddress - Hedera AccountId to receive payments (e.g. "0.0.12345")
 * @param routes - Map of route paths to payment configurations
 * @param facilitatorConfig - Facilitator server configuration
 * @returns Next.js middleware function
 */
export function paymentMiddleware(
  recipientAddress: string,
  routes: Record<string, RouteConfig>,
  facilitatorConfig: FacilitatorConfig
) {
  return async function middleware(request: NextRequest) {
    const pathname = request.nextUrl.pathname;
    
    console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`[x402 Middleware] Request to: ${pathname}`);
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);
    
    const routeConfig = routes[pathname];
    if (!routeConfig) {
      console.log(`[x402 Middleware] Route not protected, passing through`);
      return NextResponse.next();
    }

    console.log(`[x402 Middleware] Route is protected`);

    const paymentHeader = request.headers.get("X-PAYMENT");
    
    // Normalise simple network names to full Hedera network identifiers
    const simpleNetwork = routeConfig.network;
    if (!simpleNetwork) {
      throw new Error('Network not specified in route configuration');
    }
    const network = simpleNetwork === "mainnet" 
      ? HEDERA_MAINNET 
      : simpleNetwork === "testnet" 
      ? HEDERA_TESTNET 
      : simpleNetwork.startsWith("hedera-") ? simpleNetwork : `hedera-${simpleNetwork}`;
    
    const facilitatorUrl = facilitatorConfig.url;

    if (!recipientAddress) {
      return NextResponse.json(
        { error: "Server configuration error: Payment recipient not configured" },
        { status: 500 }
      );
    }

    const paymentRequirements: PaymentRequirements = {
      scheme: HEDERA_SCHEME,
      network,
      maxAmountRequired: routeConfig.price,
      resource: request.url,
      description: routeConfig.config?.description || "Access to protected resource",
      mimeType: routeConfig.config?.mimeType || "application/json",
      outputSchema: routeConfig.config?.outputSchema || null,
      payTo: recipientAddress,
      maxTimeoutSeconds: routeConfig.config?.maxTimeoutSeconds || 60,
      extra: null,
    };

    if (!paymentHeader) {
      console.log(`[x402 Middleware] No payment header — returning 402`);
      const response402: PaymentRequiredResponse = {
        x402Version: X402_VERSION,
        accepts: [paymentRequirements],
      };
      return NextResponse.json(response402, { status: 402 });
    }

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
      // Step 1: Verify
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

      const verification = await verifyResponse.json() as VerifyResponse;
      const verificationTime = verifyResponse.headers.get('x-verification-time');

      if (!verification.isValid) {
        return NextResponse.json(
          { error: "Payment verification failed", message: verification.invalidReason },
          { status: 403 }
        );
      }

      // Step 2: Settle
      const settleRequest: SettleRequest = {
        x402Version: X402_VERSION,
        paymentHeader,
        paymentRequirements,
      };
      
      const settleResponse = await fetch(`${facilitatorUrl}/settle`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settleRequest),
      });

      const settlement = await settleResponse.json() as SettleResponse;
      const settlementTime = settleResponse.headers.get('x-settlement-time');

      if (!settlement.success) {
        return NextResponse.json(
          { error: "Payment settlement failed", message: settlement.error },
          { status: 402 }
        );
      }

      console.log(`[x402 Middleware] Settlement OK. TxId: ${settlement.txHash}`);

      const response = await NextResponse.next();
      const responseHeaders = new Headers(response.headers);
      responseHeaders.set(
        "X-Payment-Response",
        Buffer.from(JSON.stringify({ settlement })).toString('base64')
      );

      if (verificationTime) responseHeaders.set('X-Verification-Time', verificationTime);
      if (settlementTime) responseHeaders.set('X-Settlement-Time', settlementTime);

      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      });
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
