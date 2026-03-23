# Quickstart for Sellers

Add payment requirements to your Next.js API in 5 minutes with x402 middleware.

## Prerequisites

| Requirement | Version |
|-------------|---------|
| **Next.js** | 15.0.0+ with App Router |
| **Node.js** | 20.0.0+ |
| **TypeScript** | 5.x (recommended) |

## Installation

```bash
npm install hedera-x402
```

> The Hedera SDK (`@hashgraph/sdk`) is included as a peer dependency.

## Step 1: Configure Wallet Address

You need a Hedera account to receive payments. The account ID and address are used on your server; your private key never leaves your environment.

### Option A: Use Existing Wallet

If you have [HashPack](https://www.hashpack.app/) or [Blade Wallet](https://bladewallet.io/), copy your Hedera account ID (e.g. `0.0.12345`) and EVM address (starts with `0x`).

### Option B: Generate Programmatically

```bash
npx tsx -e "
const { PrivateKey } = require('@hashgraph/sdk');
const key = PrivateKey.generateECDSA();
console.log('Private Key:', key.toStringRaw());
console.log('Public Key:', key.publicKey.toStringRaw());
console.log('EVM Address:', key.publicKey.toEvmAddress());
"
```

## Step 2: Configure Environment

Create `.env.local` in your project root:

```
# Your Hedera EVM wallet address (receives payments)
PAYMENT_RECIPIENT_ADDRESS=0xYOUR_EVM_ADDRESS

# Your Hedera operator account (signs transactions / sponsors fees)
HEDERA_OPERATOR_ID=0.0.YOUR_ACCOUNT_ID
HEDERA_OPERATOR_KEY=YOUR_PRIVATE_KEY_HEX

# Target network
HEDERA_NETWORK=hedera-testnet

# Facilitator service
FACILITATOR_URL=https://hedera-x402.vercel.app/api/facilitator
```

| Variable | Description |
|----------|-------------|
| `PAYMENT_RECIPIENT_ADDRESS` | Your Hedera EVM address (receives payments) |
| `HEDERA_OPERATOR_ID` | Hedera account ID in `shard.realm.num` format |
| `HEDERA_OPERATOR_KEY` | ECDSA or ED25519 private key (hex string) |
| `HEDERA_NETWORK` | `hedera-testnet` or `hedera-mainnet` |
| `FACILITATOR_URL` | Service that handles Hedera network operations |

> **Note:** The public facilitator URL shown above is free and works on both testnet and mainnet. You can optionally [self-host](../guides/facilitator-setup.md) for custom requirements.

## Step 3: Create Middleware

Create `middleware.ts` in your project root (same level as `app/` directory):

```typescript
import { paymentMiddleware } from 'hedera-x402';

export const middleware = paymentMiddleware(
  process.env.PAYMENT_RECIPIENT_ADDRESS!,
  {
    '/api/premium/weather': {
      price: '1000000',  // 0.01 HBAR (in Tinybars)
      network: 'hedera-testnet',
      config: {
        description: 'Premium weather data with 7-day forecast',
        mimeType: 'application/json'
      }
    },
    '/api/premium/stocks': {
      price: '5000000',  // 0.05 HBAR (in Tinybars)
      network: 'hedera-testnet',
      config: {
        description: 'Real-time stock market data'
      }
    }
  },
  {
    url: process.env.FACILITATOR_URL!
  }
);

export const config = {
  matcher: ['/api/premium/:path*']
};
```

### Configuration Explained

| Field | Purpose |
|-------|---------|
| **Route path** | Exact API endpoint path (e.g., `/api/premium/weather`) |
| **price** | Payment amount in Tinybars (1 HBAR = 100,000,000 Tinybars) |
| **network** | Hedera network string (`'hedera-testnet'` or `'hedera-mainnet'`) |
| **description** | Human-readable resource description |
| **matcher** | Pattern for routes the middleware applies to |

### Tinybar Pricing Reference

Hedera uses **Tinybars** as the smallest unit (like satoshis or wei):

```
1 HBAR = 100,000,000 Tinybars

Common prices (approximate at $0.05/HBAR):
  $0.001 equivalent → ~2,000 Tinybars    (0.00002 HBAR)
  $0.01  equivalent → ~20,000 Tinybars   (0.0002 HBAR)
  $0.10  equivalent → ~200,000 Tinybars  (0.002 HBAR)
  $1.00  equivalent → ~2,000,000 Tinybars (0.02 HBAR)
```

> Hedera transaction fees are pegged to USD and paid in HBAR, so your API pricing remains stable even as the HBAR price moves.

## Step 4: Create API Routes

Your API routes require **zero payment logic** - write them as normal:

```typescript
// app/api/premium/weather/route.ts
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  // This code ONLY executes after successful payment
  
  return NextResponse.json({
    location: 'San Francisco',
    temperature: 72,
    condition: 'Sunny',
    forecast: [
      { day: 'Monday', high: 73, low: 58 },
      { day: 'Tuesday', high: 70, low: 55 },
      { day: 'Wednesday', high: 68, low: 54 }
    ],
    premium: true
  });
}
```

### Payment Flow

The middleware automatically handles:

1. **No Payment** → Returns 402 with payment instructions
2. **Invalid Payment** → Returns 403 with error details
3. **Valid Payment** → Verifies → Settles → Executes your route → Returns 200

## Step 5: Test Your Setup

### Test Without Payment

```bash
npm run dev

# In another terminal
curl http://localhost:3000/api/premium/weather
```

Expected 402 response:
```json
{
  "x402Version": 1,
  "accepts": [{
    "scheme": "exact",
    "network": "hedera-testnet",
    "maxAmountRequired": "1000000",
    "payTo": "0xYOUR_EVM_ADDRESS",
    "description": "Premium weather data with 7-day forecast",
    "resource": "http://localhost:3000/api/premium/weather"
  }]
}
```

If you see this 402 response, your middleware is working correctly!

### Test With Payment

Use the client from [Quickstart for Buyers](quickstart-buyers.md):

```typescript
import { x402axios } from 'hedera-x402';

const response = await x402axios.get('http://localhost:3000/api/premium/weather', {
  privateKey: process.env.HEDERA_PRIVATE_KEY
});

console.log(response.data);
console.log('Paid:', response.paymentInfo?.transactionHash);
```

## Response Headers

Successful payments include these headers:

| Header | Description |
|--------|-------------|
| `X-PAYMENT-RESPONSE` | Payment receipt with transaction hash |
| `X-Verification-Time` | Milliseconds for payment verification |
| `X-Settlement-Time` | Milliseconds for Hedera network settlement |

## Next Steps

### For Development

- Use `hedera-testnet` for all testing
- Get free testnet HBAR from the [Hedera Portal](https://portal.hedera.com/)
- Monitor transactions on [HashScan](https://hashscan.io/testnet)

### For Production

1. **Deploy Own Facilitator** - See [Facilitator Setup](../guides/facilitator-setup.md)
2. **Switch to Mainnet** - Change `network: 'hedera-mainnet'` in configuration
3. **Monitor Performance** - Track verification and settlement times
4. **Implement Error Handling** - Handle payment failures gracefully

## Additional Resources

- [Quickstart for Buyers](quickstart-buyers.md) - Consume your protected API
- [HTTP 402 Protocol](../core-concepts/http-402.md) - Deep dive into the protocol
- [Facilitator Guide](../guides/facilitator-setup.md) - Self-hosting options
- [ERC-8004 Agent Trust Layer](../core-concepts/erc8004.md) - Add identity and reputation to agents
