# Frequently Asked Questions

## General

<details>
<summary><strong>What is x402?</strong></summary>

x402 is an open protocol specification by Coinbase that enables APIs to require cryptocurrency payments before serving responses. It uses the HTTP 402 Payment Required status code to standardize machine-to-machine micropayments without accounts, API keys, or subscriptions.

**Key Features:**

- Standardized payment protocol
- Blockchain-agnostic specification
- Machine-to-machine payments
- No authentication required

</details>

<details>
<summary><strong>Why Hedera for x402?</strong></summary>

Hedera provides optimal characteristics for micropayments:

| Feature                  | Benefit                                                                              |
| ------------------------ | ------------------------------------------------------------------------------------ |
| **Fast Finality**        | 1-3 second settlement                                                                |
| **Low Costs**            | ~$0.0001 per transaction                                                             |
| **High Throughput**      | Thousands of TPS                                                                     |
| **Predictable Fees**     | USD-pegged fee schedule, paid in HBAR — API prices stay stable                       |
| **ABFT Security**        | Asynchronous Byzantine Fault Tolerance; mathematically proven finality with no forks |
| **Mirror Node**          | REST-based balance and state checks without expensive RPC calls                      |
| **Developer Experience** | Modern TypeScript SDK with excellent tooling                                         |

These make per-API-call charging economically viable with bank-grade security guarantees.

</details>

<details>
<summary><strong>How is this different from API keys?</strong></summary>

| Aspect             | API Keys            | x402 Payments        |
| ------------------ | ------------------- | -------------------- |
| **Authentication** | Secrets to manage   | Cryptographic proofs |
| **Billing**        | Subscriptions/Tiers | Pay-per-use          |
| **Access Control** | Centralized         | Decentralized        |
| **Monetization**   | Payment processors  | Direct blockchain    |
| **Leakage Risk**   | Keys can leak       | No secrets shared    |

</details>

## Performance

<details>
<summary><strong>How fast are payments?</strong></summary>

| Operation        | Latency | Notes                         |
| ---------------- | ------- | ----------------------------- |
| **Verification** | < 50ms  | Cryptographic validation only |
| **Settlement**   | 1-3s    | Hedera network finality       |
| **Total Flow**   | ~1-3s   | From 402 to resource delivery |

Fast enough for interactive API calls.

</details>

<details>
<summary><strong>What are the costs?</strong></summary>

**Client Costs:**

- Transaction fee: ~$0.0001 (~200 Tinybars at typical HBAR prices)
- API price: Set by provider

> Hedera fees are USD-pegged, meaning the Tinybar amount adjusts automatically as HBAR price moves, keeping your costs predictable.

**Server Costs:**

- Facilitator hosting only
- No per-transaction fees

**Protocol Costs:**

- Zero — completely open source

</details>

## Implementation

<details>
<summary><strong>Do I need a blockchain wallet?</strong></summary>

**For API Providers (Sellers):**

- Need a Hedera EVM address (to receive payments)
- Don't need private key on server
- Generate: Use [HashPack](https://www.hashpack.app/) or generate programmatically:

```bash
npx tsx -e "
const { PrivateKey } = require('@hashgraph/sdk');
const key = PrivateKey.generateECDSA();
console.log('EVM Address:', key.publicKey.toEvmAddress());
"
```

**For API Consumers (Buyers):**

- Need funded Hedera account with private key
- Must have HBAR balance for payments + network fees
- Get testnet HBAR: [portal.hedera.com](https://portal.hedera.com/)

</details>

<details>
<summary><strong>Does the buyer need HBAR for gas?</strong></summary>

**Not necessarily.** The SDK supports **Sponsored Transactions** via the `HEDERA_OPERATOR_ID` fee payer mechanism.

When `SPONSORED_TRANSACTIONS` is enabled on the facilitator, the operator account (configured via `HEDERA_OPERATOR_ID` and `HEDERA_OPERATOR_KEY`) pays the Hedera network fees on behalf of the buyer. The buyer only pays the API price set by the seller.

This means buyers can make API calls using only the payment token (HBAR or HTS tokens like USDC) without needing a separate HBAR balance for gas.

See [ERC-8004 Self-Hosting](guides/erc8004-self-hosting.md) for details on configuring the operator.

</details>

<details>
<summary><strong>Do my API routes need payment code?</strong></summary>

**No.** The middleware handles everything:

```typescript
// Your route - zero payment logic needed
export async function GET() {
  return NextResponse.json({ data: "premium content" });
}
```

Middleware automatically:

- Returns 402 for missing payments
- Verifies payment structure
- Settles on Hedera network
- Only executes route after payment

</details>

<details>
<summary><strong>What is a facilitator?</strong></summary>

A **facilitator** is a service that handles Hedera network operations:

**Responsibilities:**

- Verify payment structure (< 50ms)
- Submit signed transactions to Hedera nodes (1-3s)
- Return settlement confirmation

**Deployment Options:**

1. **Public:** `https://hedera-x402.vercel.app/api/facilitator` (free)
2. **Self-Hosted (Same App):** Deploy with your API
3. **Self-Hosted (Separate):** Standalone microservice

See [Facilitator Setup](guides/facilitator-setup.md) for details.

</details>

<details>
<summary><strong>Can I charge different prices per endpoint?</strong></summary>

**Yes.** Configure each route independently:

```typescript
export const middleware = paymentMiddleware(
  recipientAddress,
  {
    "/api/weather": { price: "100000", network: "hedera-testnet" }, // ~0.001 HBAR
    "/api/stocks": { price: "500000", network: "hedera-testnet" }, // ~0.005 HBAR
    "/api/analytics": { price: "1000000", network: "hedera-testnet" }, // ~0.01 HBAR
  },
  facilitatorConfig,
);
```

</details>

## Security

<details>
<summary><strong>Is my private key exposed?</strong></summary>

**Sellers:** No private keys needed on servers. Only public EVM wallet address required.

**Buyers:** Private keys stay on client. Transactions signed locally using `getPrivateKeyFromString`, never sent to servers.

**Security Model:**

- Client signs transactions offline
- Server verifies cryptographic signatures
- Hedera provides final settlement via ABFT consensus
- All verifiable on-chain via HashScan or Mirror Node REST API

</details>

<details>
<summary><strong>Can users bypass payment?</strong></summary>

**No.** Protection is cryptographically enforced:

1. Middleware checks for X-PAYMENT header
2. Verifies cryptographic signature
3. Settles on Hedera network
4. Only executes API after confirmation

**Cannot be bypassed because:**

- Signatures cannot be forged
- Hedera transactions achieve ABFT finality — no forks or reversions
- Middleware enforces before route execution

</details>

<details>
<summary><strong>Can payments be refunded?</strong></summary>

Hedera transactions are **irreversible by default**.

**To Implement Refunds:**

1. Store client addresses from payment receipts
2. Build refund logic in your application
3. Send separate HBAR transfer transactions back

The protocol doesn't include built-in refunds.

</details>

## Production

<details>
<summary><strong>Is this production-ready?</strong></summary>

**Yes**, with proper setup:

**Required:**

- Start with `hedera-testnet` for testing
- Deploy own facilitator (or use public)
- Implement error handling
- Monitor settlement success rates
- Test thoroughly before mainnet

**Best Practices:**

- Monitor HBAR balances via Mirror Node (`getMirrorNodeBalance`)
- Log payment receipts (transaction IDs)
- Set up alerting for failures
- Use HashScan for on-chain verification

</details>

<details>
<summary><strong>How do I test without real money?</strong></summary>

**Use Hedera Testnet:**

1. Configure middleware:

```typescript
{
  network: "hedera-testnet";
}
```

2. Generate test wallet:

```bash
npx tsx scripts/generate-account.ts
```

3. Get free testnet HBAR:
   [portal.hedera.com](https://portal.hedera.com/)

4. Test complete flow with zero cost

Everything works identically to mainnet.

</details>

<details>
<summary><strong>What networks are supported?</strong></summary>

**Current Implementation:**

- `hedera-testnet` — Hedera Testnet
- `hedera-mainnet` — Hedera Mainnet

**x402 Protocol:**

- Blockchain-agnostic specification
- Implementations planned for Ethereum, Solana, and others

**Auto-Detection:**
Client automatically detects network from 402 response.

</details>

## AI & Automation

<details>
<summary><strong>How do AI agents use x402?</strong></summary>

Perfect for autonomous agent payments:

```typescript
// Agent makes autonomous payments
const data = await x402axios.get(apiUrl, {
  privateKey: process.env.AGENT_PRIVATE_KEY,
});

// No human interaction required
console.log(data.paymentInfo?.transactionHash);
```

**Benefits for Agents:**

- No account management
- No API keys to secure
- Pay-per-use automatically
- Fully autonomous operation

For on-chain agent identity and reputation tracking, see [ERC-8004 Agent Trust Layer](core-concepts/erc8004.md).

</details>

## Support

<details>
<summary><strong>Where can I get help?</strong></summary>

**Resources:**

- [Full Documentation](https://hedera-x402.vercel.app)
- [Report Issues](https://github.com/new-biiee/Hedera-x402/issues)
- [Discussions](https://github.com/new-biiee/Hedera-x402/discussions)

**Additional:**

- [x402 Protocol Spec](https://github.com/coinbase/x402)
- [Hedera Developer Docs](https://hedera.dev)
- [HashScan Explorer](https://hashscan.io)

</details>
