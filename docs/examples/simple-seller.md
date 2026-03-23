# Simple Seller Example

Complete example of a simple API that accepts x402 payments.

## Overview

This example shows the minimal setup for a payment-protected API using x402.

## Project Structure

```
simple-seller/
├── middleware.ts
├── .env.local
├── app/
│   └── api/
│       └── premium/
│           └── weather/
│               └── route.ts
└── package.json
```

## Step 1: Install Dependencies

```bash
npm install hedera-x402 @hashgraph/sdk next
```

## Step 2: Environment Variables

Create `.env.local`:

```
# Your Hedera EVM address (receives payments)
PAYMENT_RECIPIENT_ADDRESS=0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb

# Your Hedera operator account (signs/sponsors transactions)
HEDERA_OPERATOR_ID=0.0.YOUR_ACCOUNT_ID
HEDERA_OPERATOR_KEY=YOUR_PRIVATE_KEY_HEX
HEDERA_NETWORK=hedera-testnet

# Use public facilitator for testing
FACILITATOR_URL=https://hedera-x402.vercel.app/api/facilitator
```

## Step 3: Create Middleware

```typescript
// middleware.ts
import { paymentMiddleware } from "hedera-x402";

export const middleware = paymentMiddleware(
  process.env.PAYMENT_RECIPIENT_ADDRESS!,
  {
    "/api/premium/weather": {
      price: "1000000", // 0.01 HBAR (in Tinybars)
      network: "hedera-testnet",
      config: {
        description: "Premium weather data with 7-day forecast",
      },
    },
  },
  {
    url: process.env.FACILITATOR_URL!,
  },
);

export const config = {
  matcher: ["/api/premium/:path*"],
};
```

## Step 4: Create API Route

```typescript
// app/api/premium/weather/route.ts
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // This code only runs AFTER payment is verified and settled

  const weatherData = {
    location: "San Francisco",
    temperature: 72,
    condition: "Sunny",
    humidity: 65,
    windSpeed: 10,
    forecast: [
      { day: "Monday", high: 73, low: 58, condition: "Partly Cloudy" },
      { day: "Tuesday", high: 70, low: 55, condition: "Rainy" },
      { day: "Wednesday", high: 75, low: 60, condition: "Sunny" },
      { day: "Thursday", high: 74, low: 59, condition: "Sunny" },
      { day: "Friday", high: 71, low: 56, condition: "Cloudy" },
      { day: "Saturday", high: 72, low: 57, condition: "Partly Cloudy" },
      { day: "Sunday", high: 76, low: 61, condition: "Sunny" },
    ],
    premium: true,
    timestamp: new Date().toISOString(),
  };

  return NextResponse.json(weatherData);
}
```

## Step 5: Test It

### Start the dev server:

```bash
npm run dev
```

### Test without payment (should get 402):

```bash
curl http://localhost:3000/api/premium/weather
```

**Expected response:**

```json
{
  "x402Version": 1,
  "accepts": [
    {
      "scheme": "exact",
      "network": "hedera-testnet",
      "maxAmountRequired": "1000000",
      "payTo": "0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb",
      "description": "Premium weather data with 7-day forecast",
      "resource": "http://localhost:3000/api/premium/weather"
    }
  ]
}
```

### Test with payment:

See [Quickstart for Buyers](../getting-started/quickstart-buyers.md) for how to make the payment.

## Complete Files

### package.json

```json
{
  "name": "simple-seller",
  "version": "1.0.0",
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start"
  },
  "dependencies": {
    "hedera-x402": "^0.1.3",
    "@hashgraph/sdk": "^2.x",
    "next": "^15.0.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0"
  }
}
```

## Variations

### Multiple Endpoints

```typescript
export const middleware = paymentMiddleware(
  process.env.PAYMENT_RECIPIENT_ADDRESS!,
  {
    "/api/premium/weather": {
      price: "100000", // ~0.001 HBAR
      network: "hedera-testnet",
      config: { description: "Weather data" },
    },
    "/api/premium/stocks": {
      price: "500000", // ~0.005 HBAR
      network: "hedera-testnet",
      config: { description: "Stock data" },
    },
    "/api/premium/analytics": {
      price: "1000000", // ~0.01 HBAR
      network: "hedera-testnet",
      config: { description: "Analytics" },
    },
  },
  { url: process.env.FACILITATOR_URL! },
);
```

### Different Networks

```typescript
// Testnet for development
'/api/premium/weather': {
  price: '1000000',
  network: 'hedera-testnet',
}

// Mainnet for production
'/api/premium/weather': {
  price: '1000000',
  network: 'hedera-mainnet',
}
```

## Next Steps

- [Deploy to production](../guides/facilitator-setup.md)
- [Add your own facilitator](../guides/facilitator-setup.md)
- [ERC-8004 Agent Trust Layer](../core-concepts/erc8004.md)

## Source Code

Full source code: [examples/simple-seller](https://github.com/new-biiee/Hedera-x402/tree/main/examples/simple-seller)

---

**Back to:** [Examples](#)
