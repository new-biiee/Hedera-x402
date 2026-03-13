/**
 * Type definitions for x402 payment middleware
 * These will be exported when published as npm package
 */

export type RouteConfig = {
  /** Price in tinybars (HBAR). Always required. */
  price: string;
  /** Price in the token's smallest unit (e.g. micro-USDC). Optional. */
  priceToken?: string;
  network?: string;
  /**
   * When true, the facilitator treasury sponsors the tiny Hedera network gas fee
   * so the client only needs to hold enough funds for the API payment itself.
   * Requires SPONSORED_TRANSACTIONS_ENABLED=true in the server environment.
   */
  sponsored?: boolean;
  config?: {
    description?: string;
    mimeType?: string;
    outputSchema?: Record<string, any>;
    maxTimeoutSeconds?: number;
  };
};

export type FacilitatorConfig = {
  url: string; // Required for public npm package
};

