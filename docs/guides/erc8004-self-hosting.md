# ERC-8004 Self-Hosting Guide

This guide explains how to deploy the Hedera x402 facilitator — the service that verifies and settles payments — either as part of your existing Next.js application or as a standalone microservice. It also covers the **Sponsored Transactions** (fee payer) feature unique to Hedera.

---

## What is the Facilitator?

The facilitator is a backend service that sits between the x402 middleware and the Hedera network. It exposes two endpoints:

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/facilitator/verify` | POST | Validate the signed transaction (< 50ms, no on-chain call) |
| `/api/facilitator/settle` | POST | Submit the signed transaction to Hedera and return the tx hash |

The implementation lives in `app/api/facilitator/` in this repository.

---

## Option 1: Next.js Monorepo (Recommended)

If your API server is already a Next.js application, the facilitator runs as part of it. No separate deployment needed.

### Directory structure

```
your-app/
├── app/
│   ├── api/
│   │   ├── facilitator/
│   │   │   ├── verify/route.ts
│   │   │   └── settle/route.ts
│   │   └── premium/
│   │       └── weather/route.ts
│   └── ...
├── middleware.ts
└── .env.local
```

### Environment variables

Add these to `.env.local` (or your deployment environment):

```bash
# Hedera operator account — signs/submits transactions on behalf of the facilitator
HEDERA_OPERATOR_ID=0.0.YOUR_ACCOUNT_ID
HEDERA_OPERATOR_KEY=YOUR_PRIVATE_KEY_HEX

# Target network
HEDERA_NETWORK=hedera-testnet

# Optional: enable the operator to sponsor buyer gas fees
SPONSORED_TRANSACTIONS=true

# Your payment recipient (seller wallet)
PAYMENT_RECIPIENT_ADDRESS=0xYOUR_EVM_ADDRESS

# Point the middleware to the local facilitator
FACILITATOR_URL=https://your-domain.com/api/facilitator

# ERC-8004: HTS identity NFT collection and HCS reputation topic
HTS_IDENTITY_TOKEN_ID=0.0.YOUR_TOKEN_ID       # created by scripts/create-hts-collection.ts
HCS_REPUTATION_TOPIC_ID=0.0.YOUR_TOPIC_ID     # created by scripts/create-hcs-topic.ts

# Demo UI: agent ID to display in the HTS Identity Passport and HCS Trust Feed panels
# Set this to any agent ID registered in your database via the SDK or the app.
# See: docs/guides/erc8004.md → "Step 7: Connect the Live Demo to Your Agent"
NEXT_PUBLIC_DEMO_AGENT_ID=agent_1710000000000_abc123
```

### Facilitator URL in middleware

```typescript
// middleware.ts
import { paymentMiddleware } from 'hedera-x402';

export const middleware = paymentMiddleware(
  process.env.PAYMENT_RECIPIENT_ADDRESS!,
  {
    '/api/premium/weather': {
      price: '1000000',
      network: 'hedera-testnet',
    },
  },
  {
    url: process.env.FACILITATOR_URL!,  // same origin as your app
  }
);
```

---

## Option 2: Standalone Microservice

Deploy the facilitator as a separate service (e.g., a separate Vercel project, Railway app, or Docker container). This is useful when:

- Multiple seller apps share one facilitator
- You want to isolate operator key management
- You need independent scaling of payment processing

### Minimal Express server

```typescript
// server.ts
import express from 'express';
import { verifyHandler, settleHandler } from 'hedera-x402/facilitator';

const app = express();
app.use(express.json());

app.post('/verify', verifyHandler);
app.post('/settle', settleHandler);

app.listen(3001, () => {
  console.log('Facilitator running on :3001');
});
```

```bash
# .env
HEDERA_OPERATOR_ID=0.0.YOUR_ACCOUNT_ID
HEDERA_OPERATOR_KEY=YOUR_PRIVATE_KEY_HEX
HEDERA_NETWORK=hedera-testnet
SPONSORED_TRANSACTIONS=true
```

### Docker deployment

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
EXPOSE 3001
CMD ["node", "dist/server.js"]
```

```yaml
# docker-compose.yml
services:
  facilitator:
    build: .
    ports:
      - "3001:3001"
    environment:
      HEDERA_OPERATOR_ID: "0.0.YOUR_ACCOUNT_ID"
      HEDERA_OPERATOR_KEY: "${HEDERA_OPERATOR_KEY}"
      HEDERA_NETWORK: "hedera-testnet"
      SPONSORED_TRANSACTIONS: "true"
    restart: unless-stopped
```

---

## Sponsored Transactions (Fee Payer)

By default, the Hedera network requires the transaction sender to hold HBAR for network fees (~$0.0001 per tx). Sponsored Transactions allow the **operator account** (your facilitator) to pay these fees on behalf of buyers.

### How it works

When `SPONSORED_TRANSACTIONS=true`:

1. `buildSignedTokenTransferTx` (or `buildSignedTransferTx`) sets `transactionId` with the **operator** as fee payer instead of the buyer.
2. The facilitator co-signs the transaction with `HEDERA_OPERATOR_KEY` during settlement.
3. The buyer only needs a balance of the payment token (HBAR or USDC); no separate gas balance required.

### Code path

```typescript
// lib/hedera-utils.ts — sponsorAccountId triggers fee delegation
const tx = await new TransferTransaction()
  .addTokenTransfer(tokenId, senderId, -amount)
  .addTokenTransfer(tokenId, recipientId, amount)
  .setTransactionId(TransactionId.generate(feePayer))  // feePayer = operator
  .freezeWith(client);
```

### When to enable sponsorship

| Scenario | Recommendation |
|----------|----------------|
| Developer onboarding (testnet) | Enable — removes HBAR requirement for new users |
| Public API with USDC payments | Enable — buyers hold only stablecoins |
| Internal tooling | Disable — all parties control own accounts |
| High-volume production | Monitor operator HBAR balance; auto-top-up recommended |

---

## Operator Account Management

The operator account pays network fees for all sponsored transactions. Keep it funded:

### Check balance via Mirror Node

```typescript
import { getMirrorNodeBalance } from 'hedera-x402';

const { balanceTinybars, exists } = await getMirrorNodeBalance(
  process.env.HEDERA_OPERATOR_ID!,
  'hedera-testnet'
);

const hbar = Number(balanceTinybars) / 1e8;
console.log(`Operator balance: ${hbar} HBAR`);

if (hbar < 10) {
  // Alert or auto-fund from treasury
}
```

### Recommended minimum balance

| Volume | Minimum HBAR |
|--------|-------------|
| Dev / testnet | 10 HBAR (free from [portal.hedera.com](https://portal.hedera.com/)) |
| < 10k tx/day | 100 HBAR |
| 10k–100k tx/day | 1,000 HBAR |
| > 100k tx/day | Top-up automation recommended |

---

## Security Checklist

- [ ] `HEDERA_OPERATOR_KEY` is stored as a secret (not in source control)
- [ ] Facilitator is not publicly writable — only called by your middleware
- [ ] `PAYMENT_RECIPIENT_ADDRESS` is verified to be your account
- [ ] Monitor operator balance with alerting
- [ ] Use `hedera-testnet` for all development and staging
- [ ] Rotate operator key on any suspected compromise

---

## Vercel Deployment

When deploying to Vercel, add secrets via the Vercel dashboard or CLI:

```bash
vercel env add HEDERA_OPERATOR_ID
vercel env add HEDERA_OPERATOR_KEY
vercel env add HEDERA_NETWORK
vercel env add SPONSORED_TRANSACTIONS
vercel env add HTS_IDENTITY_TOKEN_ID
vercel env add HCS_REPUTATION_TOPIC_ID
vercel env add NEXT_PUBLIC_DEMO_AGENT_ID   # public — safe to expose in the browser
```

> Vercel Edge Runtime does not support the Hedera SDK's Node.js networking. Ensure `app/api/facilitator/` routes use the **Node.js runtime** (not Edge):
>
> ```typescript
> export const runtime = 'nodejs';
> ```

---

## Further Reading

- [Facilitator Core Concept](../core-concepts/facilitator.md) — Protocol-level explanation
- [ERC-8004 Integration Guide](erc8004.md) — Using Identity and Reputation in your agent
- [SDK Exports — Sponsored Transactions](../SDK-EXPORTS.md#sponsored-transactions) — `buildSignedTokenTransferTx` reference
