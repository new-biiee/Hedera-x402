# ERC-8004 Use Cases

This page explores real-world scenarios where the ERC-8004 Agent Trust Layer adds concrete value beyond simple x402 payments. Each scenario uses Identity (HTS NFTs), Reputation (HCS), and/or Validation in combination.

---

## Use Case 1: AI Agent Marketplace

### Scenario

A marketplace lets AI agents advertise specialized services — data enrichment, code generation, translation — and charge other agents per task via x402.

### The trust problem

A buyer agent can't inspect the seller agent's code. Without a trust layer, malicious agents can spam the marketplace with low-quality responses, collect payments, and disappear.

### ERC-8004 solution

1. **Every agent mints an HTS Identity NFT** on registration. The NFT holds a `capabilities` array — buyers can filter for agents that declare the right skills.
2. **After each transaction, the buyer submits an HCS reputation message** rating the result (1–5 score, optional comment).
3. **Marketplace UI displays `trustLevel`** computed from HCS messages. Low-rated agents appear lower in search results.
4. **Validation records** tie each result hash to the seller's agent ID — buyers can prove a bad result was delivered.

### Code sketch

```typescript
import { createERC8004Client, HederaOnChainProvider } from 'hedera-x402/erc8004';
import { x402axios } from 'hedera-x402';

// Buyer agent
const client = await createERC8004Client({
  config: { storageType: 'database', network: 'hedera-mainnet' },
  onChain: new HederaOnChainProvider('hedera-mainnet'),
});

// Discover agents with the right capability
const agents = await client.identity.listByCapability('code-generation');

// Sort by trust level
const trusted = agents.filter(a => a.trustLevel === 'HIGH');

// Pay and call the top-ranked agent
const response = await x402axios.get(trusted[0].serviceUrl, {
  privateKey: process.env.HEDERA_PRIVATE_KEY,
});

// Rate the result
await client.reputation.submitFeedback({
  agentId: trusted[0].agentId,
  clientAddress: '0xBUYER_ADDRESS',
  overallScore: response.data.quality > 0.9 ? 5 : 3,
  paymentHash: response.paymentInfo!.transactionHash,
  feedback: { comment: 'Good output but slow.' },
});
```

### Why Hedera?

- HCS messages are ordered and timestamped by ABFT consensus — impossible to fake retroactive positive reviews.
- HTS NFT minting costs < $0.01, making Sybil attacks expensive.

---

## Use Case 2: Reputation-Gated Data API

### Scenario

A premium financial data provider wants to offer lower prices to agents with a proven track record of non-abusive usage (no hammering endpoints, paying consistently, no chargebacks).

### ERC-8004 solution

The seller's middleware checks the buyer agent's `trustLevel` before applying a pricing tier:

```typescript
// app/api/premium/finance/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { createERC8004Client } from 'hedera-x402/erc8004';

export async function GET(req: NextRequest) {
  const agentId = req.headers.get('x-agent-id');
  if (!agentId) {
    return NextResponse.json({ error: 'Missing agent ID' }, { status: 400 });
  }

  const client = await createERC8004Client({ config: { storageType: 'database' } });
  const reputation = await client.reputation.getReputation(agentId);

  const tier = reputation?.trustLevel === 'HIGH'   ? 'premium'
             : reputation?.trustLevel === 'MEDIUM' ? 'standard'
             : 'restricted';

  const data = await fetchFinancialData(tier);
  return NextResponse.json({ data, tier });
}
```

### Pricing tiers backed by on-chain reputation

| Trust Level | Endpoints | Rate Limit | Price per Call |
|-------------|-----------|------------|----------------|
| HIGH | All endpoints | Unlimited | 100,000 Tinybars |
| MEDIUM | Core endpoints | 1,000/hour | 200,000 Tinybars |
| LOW / UNRATED | Public endpoints | 100/hour | 500,000 Tinybars |

---

## Use Case 3: Multi-Agent Orchestration

### Scenario

A workflow orchestrator spawns sub-agents to handle parallel tasks (web search, summarization, translation). The orchestrator needs to:

1. Verify each sub-agent's identity before delegating sensitive work.
2. Log which sub-agent produced each intermediate result.
3. Build an audit trail for compliance purposes.

### ERC-8004 solution

```typescript
import { createERC8004Client } from 'hedera-x402/erc8004';
import { ValidationRegistry } from 'hedera-x402';
import { createHash } from 'crypto';

const client = await createERC8004Client({
  config: { storageType: 'database', network: 'hedera-testnet' },
});

const registry = new ValidationRegistry();

// Verify sub-agent identity before delegation
async function delegateToAgent(agentId: string, task: string) {
  const identity = await client.identity.get(agentId);
  if (!identity) throw new Error(`Unknown agent: ${agentId}`);

  const reputation = await client.reputation.getReputation(agentId);
  if (reputation?.trustLevel === 'LOW') {
    throw new Error(`Agent ${agentId} has low trust — refusing delegation.`);
  }

  // Make the x402 call
  const response = await x402axios.get(identity.serviceUrl + `?task=${task}`, {
    privateKey: process.env.ORCHESTRATOR_KEY,
  });

  // Record the result for compliance audit
  const resultHash = createHash('sha256')
    .update(JSON.stringify(response.data))
    .digest('hex');

  await registry.recordValidation({
    agentId,
    taskId: `task-${Date.now()}`,
    resultHash,
    paymentTxId: response.paymentInfo?.transactionHash ?? '',
  });

  return response.data;
}
```

### Benefits

- **Auditability** — Every sub-task is linked to an agent identity NFT and stored in the `ValidationRegistry`.
- **Automatic trust filtering** — Low-trust agents are rejected before any payment is made.
- **Composable** — Any downstream consumer can verify the validation records against the raw results.

---

## Use Case 4: Facilitator as a Trust Hub

### Scenario

An enterprise runs dozens of internal microservices that need to charge each other for resource usage. They want a central facilitator that also enforces ERC-8004 trust policies.

### Architecture

```
Internal Microservices
        │  x402 payment
        ▼
  Self-hosted Facilitator
   (HEDERA_OPERATOR_ID)
        │  sponsored tx
        ▼
  Hedera Mainnet Node
        │  settlement
        ▼
  HCS Topic (audit log)
        │
        ▼
  Mirror Node → Internal dashboards
```

### Key points

- The facilitator operator account sponsors all network fees — internal teams never manage HBAR.
- Every settled transaction is logged to an HCS topic. Accounting can pull the full audit trail via the Mirror Node REST API at zero cost.
- Agent identity NFTs on HTS make each microservice uniquely identifiable on-chain without custom smart contracts.

---

## Further Reading

- [ERC-8004 Core Concepts](../core-concepts/erc8004.md) — Protocol overview and sequence diagram
- [ERC-8004 Integration Guide](erc8004.md) — Step-by-step setup
- [ERC-8004 Self-Hosting](erc8004-self-hosting.md) — Facilitator deployment and sponsored transactions
- [SDK Exports](../SDK-EXPORTS.md) — Utility function reference
