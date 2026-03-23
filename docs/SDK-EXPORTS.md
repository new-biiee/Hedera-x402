# SDK Exports - Buyer and Seller Functions

## Overview

The `hedera-x402` SDK provides functions for both **buyers** (consuming paid APIs) and **sellers** (creating paid APIs).

---

## For Buyers (Consuming Paid APIs)

### **Recommended: `x402axios`**

The simplest way to access x402-protected APIs. **Axios-compatible** with automatic payment handling!

```typescript
import { x402axios } from 'hedera-x402';

// Works exactly like axios - payment handled automatically!
const response = await x402axios.get('https://api.example.com/protected/data', {
  privateKey: '0x...'
});

console.log(response.data);
console.log(response.paymentInfo); // { transactionHash, amount, ... }
```

**Features:**
- **Axios-compatible** - Drop-in replacement for axios
- Automatically detects 402 responses
- Extracts payment requirements from response
- Builds and signs Hedera transaction
- Retries with payment
- Returns data + payment info
- Supports all axios methods: `.get()`, `.post()`, `.put()`, etc.
- Full axios configuration support (timeout, headers, etc.)

**Types:**
```typescript
// Axios-compatible request configuration
interface AxiosRequestConfig {
  url?: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';
  baseURL?: string;
  headers?: Record<string, string>;
  data?: any;
  params?: Record<string, any>;
  timeout?: number;
  responseType?: 'json' | 'text' | 'blob' | 'arraybuffer';
  // ... all standard axios options
  privateKey?: string;           // x402 payment option
  account?: Account;             // x402 payment option
}

// Axios-compatible response
interface AxiosResponse<T = any> {
  data: T;
  status: number;
  statusText: string;
  headers: Record<string, string>;
  config: AxiosRequestConfig;
  paymentInfo?: {                // x402 payment info
    transactionHash: string;
    amount: string;
    recipient: string;
    settled: boolean;
  };
}

// Backward compatibility alias
type X402Response<T = any> = AxiosResponse<T>;
```

### **Helper: `decodeXPaymentResponse`**

Decode the X-Payment-Response header to get payment settlement details.

```typescript
import { decodeXPaymentResponse } from 'hedera-x402';

const paymentResponse = decodeXPaymentResponse(
  response.headers['x-payment-response']
);

console.log(paymentResponse?.settlement?.txHash);
```

---

## For Sellers (Creating Paid APIs)

### **Recommended: `paymentMiddleware`**

Create payment-protected API routes in Next.js with simple configuration.

```typescript
import { paymentMiddleware } from 'hedera-x402';

export const middleware = paymentMiddleware(
  process.env.PAYMENT_RECIPIENT_ADDRESS!,
  {
    '/api/premium/weather': {
      price: '1000000',  // 0.01 HBAR (in Tinybars)
      network: 'hedera-testnet',
      config: { description: 'Premium weather data' },
    },
  },
  { 
    url: 'https://your-domain.com/api/facilitator'
  }
);

export const config = {
  matcher: ['/api/premium/:path*'],
};
```

**Features:**
- Automatically returns 402 for unpaid requests
- Verifies payment signatures
- Settles payments on Hedera network
- Returns protected resources
- Adds transaction hash to response headers

**Types:**
```typescript
interface RouteConfig {
  price: string;              // Amount in Tinybars (1 HBAR = 100,000,000 Tinybars)
  network?: string;           // e.g. 'hedera-testnet' | 'hedera-mainnet' (default: 'hedera-testnet')
  config?: {
    description?: string;
    mimeType?: string;
    outputSchema?: Record<string, any>;
    maxTimeoutSeconds?: number;
  };
}

interface FacilitatorConfig {
  url: string;                // Base facilitator URL
}
```

### **Advanced: Facilitator Functions**

For custom implementations, use these low-level functions:

```typescript
import { 
  verifyPaymentSimple, 
  settlePaymentSimple,
  createPaymentResponse 
} from 'hedera-x402';

// Verify a payment (checks signature only, no blockchain)
const facilitatorBaseUrl = 'https://your-domain.com/api/facilitator';
const signedTransaction = paymentHeader; // hex X-PAYMENT header value

const verification = await verifyPaymentSimple(
  facilitatorBaseUrl,
  signedTransaction,
  '0xEXPECTED_RECIPIENT',
  '1000000',
  'hedera-testnet'
);

// Settle a payment (submit to Hedera network)
const settlement = await settlePaymentSimple(
  facilitatorBaseUrl,
  signedTransaction,
  'hedera-testnet'
);

// Create X-Payment-Response header payload from settlement result
const header = createPaymentResponse(settlement);
```

---

## Utility Functions

For advanced use cases, the SDK also exports Hedera utilities:

```typescript
import {
  getHederaClient,
  getPrivateKeyFromString,
  buildSignedTransferTx,
  buildSignedTokenTransferTx,
  getMirrorNodeBalance,
} from 'hedera-x402';

// Get configured Hedera client for a given network
const client = getHederaClient('hedera-testnet');

// Parse a private key string (auto-detects ECDSA hex or ED25519)
const privateKey = getPrivateKeyFromString('0x...');

// Build a signed HBAR transfer transaction (returns hex-encoded bytes)
const hbarTxHex = await buildSignedTransferTx(
  '0.0.12345',       // sender account ID
  '0xRECIPIENT',     // recipient EVM address
  BigInt('1000000'), // amount in Tinybars
  privateKey,
  'hedera-testnet'
);

// Build a signed HTS token transfer (e.g., USDC) - returns hex-encoded bytes
const usdcTxHex = await buildSignedTokenTransferTx(
  '0.0.12345',       // sender account ID
  '0.0.67890',       // recipient account ID
  '0.0.456789',      // HTS token ID (e.g., USDC on Hedera)
  BigInt('1000000'), // amount in token's smallest unit
  privateKey,
  'hedera-testnet',
  '0.0.11111'        // optional: sponsor account ID pays network fees
);

// Check account balance via Mirror Node REST API (no RPC required)
const { balanceTinybars, exists } = await getMirrorNodeBalance(
  '0.0.12345',
  'hedera-testnet'
);
```

### Dual Asset Support: HBAR & USDC

The SDK supports payments in both native **HBAR** and **HTS fungible tokens** (e.g., USDC):

| Function | Asset | Notes |
|----------|-------|-------|
| `buildSignedTransferTx` | HBAR | Uses `CryptoTransfer`; amount in Tinybars |
| `buildSignedTokenTransferTx` | HTS token (USDC, etc.) | Uses `TokenTransfer`; amount in token decimals |

Both functions return hex-encoded signed transaction bytes ready to submit to the facilitator via the `X-PAYMENT` header.

### Sponsored Transactions

Pass a `sponsorAccountId` to `buildSignedTokenTransferTx` to enable fee sponsorship. The sponsor's account (`HEDERA_OPERATOR_ID`) pays the Hedera network fees, so buyers only pay the API price — no HBAR gas balance required:

```typescript
const txHex = await buildSignedTokenTransferTx(
  buyerAccountId,
  sellerAccountId,
  usdcTokenId,
  amount,
  buyerPrivateKey,
  'hedera-testnet',
  process.env.HEDERA_OPERATOR_ID  // operator sponsors the fee
);
```

---

## ERC-8004 Trust Layer (Identity, Reputation, Validation)

ERC-8004 is available via a dedicated subpath export with a flexible client SDK:

```typescript
import { createERC8004Client } from 'hedera-x402/erc8004';
```

### Quick Start (Zero Config)

```typescript
import { createERC8004Client } from 'hedera-x402/erc8004';

// Create client with memory storage (no database required!)
const client = await createERC8004Client();

// Register an agent identity
const { identity } = await client.identity.register({
  agentId: 'my-agent-123',
  agentCard: {
    name: 'My Weather Agent',
    description: 'Provides real-time weather data',
    version: '1.0.0',
    capabilities: ['data-fetch', 'payment'],
    protocols: ['x402'],
    supportedNetworks: ['hedera-testnet'],
    owner: { address: '0x...', publicKey: '0x...' },
  },
});

// Submit reputation feedback
await client.reputation.submitFeedback({
  agentId: 'my-agent-123',
  clientAddress: '0xclient...',
  overallScore: 5,
  paymentHash: '0xtx...',
  feedback: { comment: 'Fast response!' },
});

// Get agent reputation
const reputation = await client.reputation.getReputation('my-agent-123');
console.log('Trust Level:', reputation?.trustLevel);
```

### Storage Options

| Mode | Description | Use Case |
|------|-------------|----------|
| `memory` | In-memory (default) | SDK consumers, testing, stateless |
| `database` | PostgreSQL | Production deployments |
| `custom` | User-provided | Other databases |

```typescript
// Memory mode (default - no setup required)
const client = await createERC8004Client({
  config: { storageType: 'memory', skipAgentValidation: true },
});

// Database mode (requires DATABASE_URL env var)
const client = await createERC8004Client({
  config: { storageType: 'database', skipAgentValidation: false },
});
```

### On-Chain Integration (Optional)

Enable on-chain to mint identity NFTs on Hedera Token Service (HTS):

```typescript
import { createERC8004Client, HederaOnChainProvider } from 'hedera-x402/erc8004';

const client = await createERC8004Client({
  config: {
    storageType: 'memory',
    network: 'hedera-testnet',
  },
  onChain: new HederaOnChainProvider('hedera-testnet'),
});

// Now register will also mint an HTS NFT (AGID token)
const { identity, onChainResult } = await client.identity.register({...});
console.log('NFT minted, serial:', onChainResult?.serialNumber);
```

### Legacy Direct Registry Access

For advanced use cases, the low-level registries are still available:

```typescript
import {
  IdentityRegistry,
  ReputationRegistry,
  ValidationRegistry,
  createAgentCard,
  calculateTrustLevel,
  getTrustLevelLabel,
  TrustLevel,
} from 'hedera-x402';
```

---

## Complete Export List

### **Buyer Functions**
- `x402axios` - Make paid API requests (RECOMMENDED)
- `decodeXPaymentResponse` - Decode payment response headers

### **Seller Functions**
- `paymentMiddleware` - Next.js middleware for protected routes (RECOMMENDED)
- `verifyPaymentSimple` - Verify payment signatures
- `settlePaymentSimple` - Submit payments to Hedera network
- `createPaymentResponse` - Create payment response headers

### **Hedera Utilities**
- `getHederaClient` - Get configured Hedera client
- `getPrivateKeyFromString` - Parse ECDSA/ED25519 private key from hex string
- `buildSignedTransferTx` - Build signed HBAR transfer (hex bytes)
- `buildSignedTokenTransferTx` - Build signed HTS token transfer with optional fee sponsorship (hex bytes)
- `getMirrorNodeBalance` - Check account balance via Mirror Node REST API

### **ERC-8004 Client SDK** (NEW - Recommended)
- `createERC8004Client` - Factory function for full client
- `ERC8004Client` - Main client class
- `IdentityClient` - Identity operations
- `ReputationClient` - Reputation operations  
- `ValidationClient` - Validation operations
- `InMemoryIdentityStorage`, `InMemoryReputationStorage`, `InMemoryValidationStorage`
- `HederaOnChainProvider`, `NullOnChainProvider`

### **ERC-8004 (Legacy Registry Access)**
- `IdentityRegistry`, `createAgentCard`, `validateAgentCard`
- `ReputationRegistry`, `calculateTrustLevel`, `getTrustLevelLabel`
- `ValidationRegistry`
- `TrustLevel`

### **Types**
- `WithPaymentInterceptorOptions` - Options for buyer requests
- `X402Response` - Response with payment info
- `X402PaymentResponse` - Payment response header structure
- `RouteConfig` - Middleware route configuration
- `FacilitatorConfig` - Facilitator endpoint configuration

---

## Quick Start Examples

### **Buyer Example**
```typescript
import { x402axios } from 'hedera-x402';

const response = await x402axios({
  privateKey: process.env.HEDERA_PRIVATE_KEY!,
  url: 'https://api.example.com/premium/data'
});
console.log(response.data);
```

### **Seller Example**
```typescript
import { paymentMiddleware } from 'hedera-x402';

export const middleware = paymentMiddleware(
  process.env.RECIPIENT_ADDRESS!,
  { '/api/premium/data': { price: '1000000', network: 'hedera-testnet' } },
  { url: process.env.FACILITATOR_URL! }
);
```

---

## Summary

**Buyers need:**
- `x402axios` - One function to rule them all!

**Sellers need:**
- `paymentMiddleware` - One middleware to protect all routes!

That's it! Both sides have simple, one-line solutions.
