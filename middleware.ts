/**
 * Next.js Middleware Configuration
 *
 * Configures x402 payment protection for API routes using Hedera HBAR.
 * Prices are defined in lib/protected-apis-config.ts and shared with the
 * frontend via /api/pricing so the UI always shows the authoritative amounts.
 */

import { paymentMiddleware } from "./lib/x402-middleware";
import { PROTECTED_APIS } from "./lib/protected-apis-config";

// Build the route-config map from the single source of truth.
const routeMap = Object.fromEntries(
  PROTECTED_APIS.map((api) => [
    api.path,
    {
      price: api.price,
      priceToken: api.priceToken,
      sponsored: true,
      network: process.env.HEDERA_NETWORK!,
      config: { description: api.description },
    },
  ]),
);

export const middleware = paymentMiddleware(
  process.env.PAYMENT_RECIPIENT_ADDRESS!,
  routeMap,
  {
    url: process.env.FACILITATOR_URL!,
  },
);

export const config = {
  matcher: ["/api/protected/:path*"],
};
