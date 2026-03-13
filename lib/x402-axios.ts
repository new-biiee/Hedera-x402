/**
 * x402-axios for Hedera
 *
 * Axios-compatible HTTP client with automatic x402 payment support using Hedera HBAR.
 * When a 402 Payment Required response is received, this client:
 *   1. Extracts payment requirements (recipient AccountId, amount in tinybars, network)
 *   2. Checks the sender's HBAR balance via mirror node
 *   3. Builds and signs a Hedera TransferTransaction
 *   4. Serialises the signed tx to hex and retries the request with an X-PAYMENT header
 *
 * Usage:
 * ```typescript
 * import { x402axios } from '@/lib/x402-axios';
 * const response = await x402axios.get('/api/protected/weather', {
 *   privateKey: process.env.AGENT_PRIVATE_KEY,
 *   accountId: '0.0.12345',
 * });
 * ```
 */

import { Client, PrivateKey } from "@hashgraph/sdk";
import {
  getMirrorNodeBalance,
  normaliseNetwork,
  buildSignedTransferTx,
  buildSignedTokenTransferTx,
  getPrivateKeyFromString,
} from "./hedera-utils";

const clientCache = new Map<string, Client>();

function getHederaClient(network: string): Client {
  if (!clientCache.has(network)) {
    const isMainnet = network === "hedera-mainnet";
    const client = isMainnet ? Client.forMainnet() : Client.forTestnet();
    clientCache.set(network, client);
  }
  return clientCache.get(network)!;
}

/** Each named stage in the x402 payment lifecycle. */
export type FlowStepId =
  | "hts_identity"      // UI-only: pre-payment NFT passport fetch
  | "initial_request"
  | "got_402"
  | "parsing_payment"
  | "building_tx"
  | "retry_request"
  | "verifying"
  | "settling"
  | "hcs_attestation"   // UI-only: post-payment HCS reputation submission
  | "success";

/** Emitted by onStep at each stage of the payment flow. */
export interface FlowStep {
  id: FlowStepId;
  status: "active" | "done" | "error";
  /** Human-readable extra info (amount, txHash, etc.) */
  detail?: string;
  /** Milliseconds since x402axiosMain was called */
  elapsedMs?: number;
}

export interface AxiosRequestConfig {
  url?: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | "HEAD" | "OPTIONS";
  baseURL?: string;
  headers?: Record<string, string>;
  data?: any;
  params?: Record<string, any>;
  timeout?: number;
  responseType?: "json" | "text" | "blob" | "arraybuffer" | "document" | "stream";
  validateStatus?: (status: number) => boolean;
  transformRequest?: ((data: any, headers?: any) => any)[];
  transformResponse?: ((data: any) => any)[];
  /** Hedera private key string (DER or raw ECDSA hex) */
  privateKey?: string;
  /** Hedera AccountId of the payer ("0.0.XXXXX") */
  accountId?: string;
  /**
   * When true and the server offers a token (USDC) payment option,
   * prefer paying with the HTS token instead of HBAR.
   */
  preferToken?: boolean;
  /**
   * Optional callback fired at each stage of the x402 payment lifecycle.
   * Use this to drive animated flow diagrams or progress UIs.
   */
  onStep?: (step: FlowStep) => void;
}

export interface AxiosResponse<T = any> {
  data: T;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  config: AxiosRequestConfig;
  paymentInfo?: {
    transactionHash: string;
    amount: string;
    recipient: string;
    settled: boolean;
  };
}

export type X402Response<T = any> = AxiosResponse<T>;

/** @deprecated Use AxiosRequestConfig instead. */
export type WithPaymentInterceptorOptions = AxiosRequestConfig;

export interface X402PaymentResponse {
  settlement?: {
    txHash: string;
    networkId: string;
    success: boolean;
  };
}

export function decodeXPaymentResponse(header: string | null): X402PaymentResponse | null {
  if (!header) return null;
  try {
    return JSON.parse(Buffer.from(header, "base64").toString("utf-8"));
  } catch {
    return null;
  }
}

function buildURL(config: AxiosRequestConfig): string {
  let url = config.url || "";
  if (config.baseURL) {
    url = config.baseURL.replace(/\/$/, "") + "/" + url.replace(/^\//, "");
  }
  if (config.params) {
    const sp = new URLSearchParams();
    Object.entries(config.params).forEach(([k, v]) => {
      if (v !== null && v !== undefined) sp.append(k, String(v));
    });
    const qs = sp.toString();
    if (qs) url += (url.includes("?") ? "&" : "?") + qs;
  }
  return url;
}

async function readResponseBody(response: Response, responseType: string): Promise<any> {
  if (responseType === "text") return response.text();
  if (responseType === "blob") return response.blob();
  if (responseType === "arraybuffer") return response.arrayBuffer();

  // Default: JSON
  const contentType = response.headers.get("content-type") || "";
  const text = await response.text();

  if (contentType.includes("text/html") || text.trim().startsWith("<!")) {
    throw new Error(
      `API returned HTML instead of JSON. Status: ${response.status}. This usually means the URL is wrong.`
    );
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON response. Preview: ${text.substring(0, 100)}`);
  }
}

async function x402axiosMain<T = any>(
  configOrUrl: string | AxiosRequestConfig,
  config?: AxiosRequestConfig
): Promise<AxiosResponse<T>> {
  const finalConfig: AxiosRequestConfig =
    typeof configOrUrl === "string"
      ? { ...config, url: configOrUrl }
      : configOrUrl;

  const {
    privateKey: configPrivateKey,
    accountId: configAccountId,
    method = "GET",
    data,
    headers = {},
    timeout,
    responseType = "json",
    preferToken = false,
    onStep,
  } = finalConfig;

  const flowStart = Date.now();
  const step = (id: FlowStepId, status: FlowStep["status"], detail?: string) => {
    if (onStep) onStep({ id, status, detail, elapsedMs: Date.now() - flowStart });
  };

  // Fall back to the demo buyer keypair from env vars when the caller
  // didn't supply credentials explicitly (e.g. agent chat in demo mode).
  // Server-side only: DEMO_BUYER_* are not NEXT_PUBLIC_ so they are
  // undefined in the browser, which is fine — browser callers must
  // always pass credentials explicitly via config.
  const privateKeyStr =
    configPrivateKey ||
    (typeof process !== "undefined" ? process.env.DEMO_BUYER_PRIVATE_KEY : undefined);
  const accountIdStr =
    configAccountId ||
    (typeof process !== "undefined" ? process.env.DEMO_BUYER_ACCOUNT_ID : undefined);

  const url = buildURL(finalConfig);

  const init: RequestInit = {
    method,
    headers: { "Content-Type": "application/json", ...headers },
  };

  if (data && ["POST", "PUT", "PATCH"].includes(method)) {
    init.body = typeof data === "object" ? JSON.stringify(data) : data;
  }

  if (timeout) {
    const controller = new AbortController();
    setTimeout(() => controller.abort(), timeout);
    init.signal = controller.signal;
  }

  // Step 1 — Initial request (no payment)
  step("initial_request", "active");
  let response = await fetch(url, init);
  let responseData = await readResponseBody(response, responseType);

  if (response.status !== 402) {
    step("initial_request", "done", `${response.status} ${response.statusText}`);
    return {
      data: responseData as T,
      status: response.status,
      statusText: response.statusText,
      headers: Object.fromEntries(Array.from((response.headers as any).entries?.() ?? [])),
      config: finalConfig,
    };
  }

  step("initial_request", "done", "GET sent");
  step("got_402", "done", "402 Payment Required received");

  // Step 2 — Parse 402 payment requirements; pick token entry if preferred
  step("parsing_payment", "active");
  console.log("[x402-axios] 402 received — processing payment...");

  const allAccepts: any[] = responseData.accepts ?? [responseData];

  // Find a token (USDC) offer if client opts in
  const tokenOffer = preferToken
    ? allAccepts.find((a: any) => a.extra?.tokenId)
    : null;
  const paymentReqs = tokenOffer ?? allAccepts[0];

  const recipient: string = paymentReqs.payTo ?? paymentReqs.paymentAddress;
  const amount: string = paymentReqs.maxAmountRequired ?? paymentReqs.price;
  const networkId: string = paymentReqs.network;
  const scheme: string = paymentReqs.scheme ?? "exact";
  const tokenId: string | undefined = paymentReqs.extra?.tokenId;

  if (!recipient || !amount || !networkId) {
    step("parsing_payment", "error", "Invalid 402 response");
    throw new Error("Invalid 402 response: missing payment requirements");
  }

  const paymentUnit = tokenId
    ? (paymentReqs.extra?.asset ?? "token units")
    : "tinybars";
  step("parsing_payment", "done", `Pay ${amount} ${paymentUnit} → ${recipient}`);

  if (!privateKeyStr || !accountIdStr) {
    throw new Error(
      "x402-axios: privateKey and accountId are required for paid requests. " +
      "Pass them in the request config or set DEMO_BUYER_PRIVATE_KEY / DEMO_BUYER_ACCOUNT_ID env vars."
    );
  }

  const credentialSource = configPrivateKey ? "config" : "DEMO_BUYER env vars";
  console.log(`[x402-axios] Using credentials from: ${credentialSource} | accountId: ${accountIdStr}`);

  const network = normaliseNetwork(networkId);
  const privateKey = getPrivateKeyFromString(privateKeyStr);

  // When the server advertises a sponsorAccountId, the facilitator treasury
  // pays the tiny Hedera network gas fee — the client only needs the API amount.
  const sponsorAccountId: string | undefined = paymentReqs.extra?.sponsorAccountId;
  const isSponsored = Boolean(sponsorAccountId);

  let txHex: string;
  step("building_tx", "active");

  if (tokenId) {
    // Step 3a — Token (USDC) payment path
    console.log(`[x402-axios] Building HTS token transfer (${paymentReqs.extra?.asset ?? "token"} ${tokenId})${isSponsored ? " [sponsored]" : ""}...`);
    txHex = await buildSignedTokenTransferTx(
      accountIdStr,
      recipient,
      tokenId,
      BigInt(amount),
      privateKey,
      network,
      sponsorAccountId
    );
    console.log(`[x402-axios] Token transfer signed (${txHex.length / 2} bytes)`);
  } else {
    // Step 3b — HBAR payment path (default)
    console.log("[x402-axios] Checking sender HBAR balance...");
    const { balanceTinybars } = await getMirrorNodeBalance(accountIdStr, network);
    const amountBig = BigInt(amount);

    if (isSponsored) {
      // Sponsored: facilitator covers gas — client only needs the API payment amount.
      if (BigInt(balanceTinybars) < amountBig) {
        throw new Error(
          `INSUFFICIENT_BALANCE: Available ${balanceTinybars} tinybars, ` +
            `Required ${amountBig} tinybars (gas fee sponsored by facilitator)`
        );
      }
    } else {
      const estimatedFee = BigInt(5_000_000);
      const totalRequired = amountBig + estimatedFee;
      if (BigInt(balanceTinybars) < totalRequired) {
        const missing = totalRequired - BigInt(balanceTinybars);
        throw new Error(
          `INSUFFICIENT_BALANCE: Available ${balanceTinybars} tinybars, ` +
            `Required ${totalRequired} tinybars (amount: ${amountBig} + fee: ${estimatedFee}), ` +
            `Missing ${missing} tinybars`
        );
      }
    }
    console.log(`[x402-axios] HBAR balance check passed${isSponsored ? " [sponsored — gas covered by facilitator]" : ""}`);

    console.log(`[x402-axios] Building Hedera HBAR TransferTransaction${isSponsored ? " [sponsored]" : ""}...`);
    txHex = await buildSignedTransferTx(
      accountIdStr,
      recipient,
      amountBig,
      privateKey,
      network,
      sponsorAccountId
    );
    console.log(`[x402-axios] HBAR transaction signed (${txHex.length / 2} bytes)`);
  }

  step("building_tx", "done", isSponsored ? "Signed (gas sponsored)" : "Signed & ready");

  // Step 4 — Build X-PAYMENT header
  const paymentPayload = {
    x402Version: 1,
    scheme,
    network: networkId,
    payload: {
      transaction: txHex,
      ...(tokenId ? { tokenId, asset: paymentReqs.extra?.asset } : {}),
    },
  };
  const paymentHeader = JSON.stringify(paymentPayload);

  // Step 5 — Retry request with payment
  step("retry_request", "active");
  console.log("[x402-axios] Retrying request with X-PAYMENT header...");
  const paidInit: RequestInit = {
    ...init,
    headers: {
      ...(init.headers as Record<string, string>),
      "X-PAYMENT": paymentHeader,
    },
  };

  response = await fetch(url, paidInit);
  responseData = await readResponseBody(response, responseType);
  step("retry_request", "done", `${response.status} ${response.statusText}`);

  // Step 6 — Extract payment info from response header
  let paymentInfo: AxiosResponse["paymentInfo"];
  const paymentResponseHeader = response.headers.get("x-payment-response");
  const verificationMs = response.headers.get("x-verification-time");
  const settlementMs = response.headers.get("x-settlement-time");

  if (paymentResponseHeader) {
    const decoded = decodeXPaymentResponse(paymentResponseHeader);
    if (decoded?.settlement?.txHash) {
      paymentInfo = {
        transactionHash: decoded.settlement.txHash,
        amount,
        recipient,
        settled: decoded.settlement.success === true,
      };
      step("verifying", "done", verificationMs ? `${verificationMs}ms` : undefined);
      step("settling", "done", settlementMs ? `${settlementMs}ms — txHash: ${decoded.settlement.txHash}` : decoded.settlement.txHash);
      step("success", "done", `200 OK`);
    }
  } else if (response.status === 200) {
    step("verifying", "done");
    step("settling", "done");
    step("success", "done", "200 OK");
  }

  return {
    data: responseData as T,
    status: response.status,
    statusText: response.statusText,
    headers: Object.fromEntries(Array.from((response.headers as any).entries?.() ?? [])),
    config: finalConfig,
    paymentInfo,
  };
}

// ─── Axios-like convenience API ───────────────────────────────────────────

export const x402axios = Object.assign(
  async function <T = any>(
    configOrUrl: string | AxiosRequestConfig,
    config?: AxiosRequestConfig
  ): Promise<AxiosResponse<T>> {
    return x402axiosMain<T>(configOrUrl, config);
  },
  {
    get: <T = any>(url: string, config?: AxiosRequestConfig) =>
      x402axiosMain<T>({ ...config, url, method: "GET" }),

    post: <T = any>(url: string, data?: any, config?: AxiosRequestConfig) =>
      x402axiosMain<T>({ ...config, url, method: "POST", data }),

    put: <T = any>(url: string, data?: any, config?: AxiosRequestConfig) =>
      x402axiosMain<T>({ ...config, url, method: "PUT", data }),

    patch: <T = any>(url: string, data?: any, config?: AxiosRequestConfig) =>
      x402axiosMain<T>({ ...config, url, method: "PATCH", data }),

    delete: <T = any>(url: string, config?: AxiosRequestConfig) =>
      x402axiosMain<T>({ ...config, url, method: "DELETE" }),

    head: <T = any>(url: string, config?: AxiosRequestConfig) =>
      x402axiosMain<T>({ ...config, url, method: "HEAD" }),

    create: (defaultConfig?: AxiosRequestConfig) =>
      Object.assign(
        async function <T = any>(
          configOrUrl: string | AxiosRequestConfig,
          config?: AxiosRequestConfig
        ): Promise<AxiosResponse<T>> {
          const merged = {
            ...defaultConfig,
            ...(typeof configOrUrl === "string"
              ? { ...config, url: configOrUrl }
              : configOrUrl),
          };
          return x402axiosMain<T>(merged);
        },
        {
          get: <T = any>(url: string, config?: AxiosRequestConfig) =>
            x402axiosMain<T>({ ...defaultConfig, ...config, url, method: "GET" }),
          post: <T = any>(url: string, data?: any, config?: AxiosRequestConfig) =>
            x402axiosMain<T>({ ...defaultConfig, ...config, url, method: "POST", data }),
          put: <T = any>(url: string, data?: any, config?: AxiosRequestConfig) =>
            x402axiosMain<T>({ ...defaultConfig, ...config, url, method: "PUT", data }),
          patch: <T = any>(url: string, data?: any, config?: AxiosRequestConfig) =>
            x402axiosMain<T>({ ...defaultConfig, ...config, url, method: "PATCH", data }),
          delete: <T = any>(url: string, config?: AxiosRequestConfig) =>
            x402axiosMain<T>({ ...defaultConfig, ...config, url, method: "DELETE" }),
        }
      ),
  }
);
