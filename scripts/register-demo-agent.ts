/**
 * Register a demo agent with a full on-chain HTS NFT identity.
 *
 * This script:
 *   1. Creates an HTS NFT collection (if HTS_IDENTITY_TOKEN_ID is not already set)
 *   2. Creates an HCS reputation topic (if HCS_REPUTATION_TOPIC_ID is not already set)
 *   3. Registers the agent identity in the database
 *   4. Mints an HTS NFT for the agent
 *   5. Prints the env vars you need to add to .env.local
 *
 * Prerequisites:
 *   - HEDERA_OPERATOR_ID and HEDERA_OPERATOR_KEY in .env.local
 *   - DATABASE_URL in .env.local (Neon PostgreSQL)
 *   - At least ~1 HBAR on the operator account (get free testnet HBAR at portal.hedera.com)
 *
 * Usage:
 *   npx tsx scripts/register-demo-agent.ts [agent-id] [agent-name]
 *
 * Examples:
 *   npx tsx scripts/register-demo-agent.ts
 *   npx tsx scripts/register-demo-agent.ts my-demo-agent "My Demo Agent"
 */

// dotenv MUST run before any module that reads process.env at load time.
// lib/db/index.ts throws if DATABASE_URL is missing, so we dynamic-import
// it inside main() after dotenv has populated the environment.
import { config } from "dotenv";
config({ path: ".env.local" });

import {
  Client,
  TokenMintTransaction,
  TokenId,
  PrivateKey,
} from "@hashgraph/sdk";

import {
  createIdentityNFTCollection,
  createReputationTopic,
  getMirrorNodeBalance,
  getPrivateKeyFromString,
} from "../lib/hedera-utils";

// ── Config ──────────────────────────────────────────────────────────────────

const NETWORK = process.env.HEDERA_NETWORK || "hedera-testnet";
const NETWORK_SHORT = NETWORK.replace("hedera-", "");
const OPERATOR_ID = process.env.HEDERA_OPERATOR_ID;
const OPERATOR_KEY = process.env.HEDERA_OPERATOR_KEY;

// Accept agent ID and name from CLI args, fall back to defaults
const cliAgentId = process.argv[2];
const cliAgentName = process.argv[3];
const AGENT_ID = cliAgentId || `demo-agent-${Date.now()}`;
const AGENT_NAME = cliAgentName || "Demo Agent";

// Determine EVM address from operator key (used as the agent wallet address)
function operatorEvmAddress(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { PrivateKey } = require("@hashgraph/sdk");
    const key = PrivateKey.fromStringECDSA(OPERATOR_KEY!);
    return "0x" + key.publicKey.toEvmAddress();
  } catch {
    // If the key is not ECDSA, derive a placeholder
    return "0x0000000000000000000000000000000000000000";
  }
}

// ── Main ────────────────────────────────────────────────────────────────────

async function main() {
  console.log("==========================================================");
  console.log(" Hedera x402 — Register Demo Agent with HTS NFT Identity");
  console.log("==========================================================\n");

  // Validate prerequisites
  if (!OPERATOR_ID || !OPERATOR_KEY) {
    console.error(
      "❌  HEDERA_OPERATOR_ID and HEDERA_OPERATOR_KEY must be set in .env.local\n" +
        "   Get free testnet credentials at: https://portal.hedera.com/\n"
    );
    process.exit(1);
  }

  if (!process.env.DATABASE_URL) {
    console.error(
      "❌  DATABASE_URL must be set in .env.local\n" +
        "   Run the DB migration first: npx tsx scripts/run-migration.ts\n"
    );
    process.exit(1);
  }

  // Check operator balance
  console.log(`Network:     ${NETWORK}`);
  console.log(`Operator:    ${OPERATOR_ID}`);
  console.log(`Agent ID:    ${AGENT_ID}`);
  console.log(`Agent name:  ${AGENT_NAME}\n`);

  try {
    const { balanceTinybars } = await getMirrorNodeBalance(OPERATOR_ID, NETWORK);
    const hbar = (Number(balanceTinybars) / 1e8).toFixed(4);
    console.log(`Operator balance: ${hbar} HBAR`);
    if (Number(hbar) < 0.5) {
      console.warn(
        "\n⚠️  Low balance — HTS collection creation and NFT minting each cost a small fee." +
          "\n   Get free testnet HBAR at: https://portal.hedera.com/\n"
      );
    }
  } catch {
    console.warn("  (Could not fetch balance — continuing anyway)\n");
  }

  // ── Step 1: HTS NFT Collection ──────────────────────────────────────────

  let htsTokenId = process.env.HTS_IDENTITY_TOKEN_ID;
  const operatorPubKeyHex = getPrivateKeyFromString(OPERATOR_KEY!).publicKey.toStringRaw();

  if (htsTokenId) {
    // Verify the existing collection's supply key matches our operator key
    const mirrorBase = NETWORK === "hedera-mainnet"
      ? "https://mainnet-public.mirrornode.hedera.com"
      : "https://testnet.mirrornode.hedera.com";

    let supplyKeyHex: string | null = null;
    try {
      const r = await fetch(`${mirrorBase}/api/v1/tokens/${htsTokenId}`);
      if (r.ok) {
        const data: any = await r.json();
        supplyKeyHex = (data.supply_key?.key ?? "").toLowerCase();
      }
    } catch {
      // mirror node unreachable — proceed optimistically
    }

    const operatorMatches = supplyKeyHex === null
      || supplyKeyHex === operatorPubKeyHex.toLowerCase();

    if (operatorMatches) {
      console.log(`\n[1/3] HTS collection already configured: ${htsTokenId}`);
      console.log(`      HashScan: https://hashscan.io/${NETWORK_SHORT}/token/${htsTokenId}`);
    } else {
      console.log(`\n[1/3] Existing HTS collection ${htsTokenId} has a different supply key.`);
      console.log(`      Creating a new collection with the current operator key…`);
      htsTokenId = null!;
    }
  }

  if (!htsTokenId) {
    // Use the operator itself as treasury so we need only one signature.
    // The supply key is also the operator key, so mint transactions work out of the box.
    htsTokenId = await createIdentityNFTCollection(
      OPERATOR_ID!,  // treasury = operator → no extra sig needed
      0,             // no royalty fee for the demo collection
      NETWORK
    );
    console.log(`      ✅ New Token ID: ${htsTokenId}`);
    console.log(`      HashScan: https://hashscan.io/${NETWORK_SHORT}/token/${htsTokenId}`);
    console.log(`      ⚠️  Update HTS_IDENTITY_TOKEN_ID in your .env.local (shown in final summary).`);
  }

  // ── Step 2: HCS Reputation Topic ────────────────────────────────────────

  let hcsTopicId = process.env.HCS_REPUTATION_TOPIC_ID;

  if (hcsTopicId) {
    console.log(`\n[2/3] HCS topic already configured: ${hcsTopicId}`);
    console.log(`      HashScan: https://hashscan.io/${NETWORK_SHORT}/topic/${hcsTopicId}`);
  } else {
    console.log("\n[2/3] Creating HCS reputation topic…");
    hcsTopicId = await createReputationTopic(NETWORK);
    console.log(`      ✅ Topic ID: ${hcsTopicId}`);
    console.log(`      HashScan: https://hashscan.io/${NETWORK_SHORT}/topic/${hcsTopicId}`);
  }

  // ── Step 3: Register identity in DB + mint HTS NFT ──────────────────────

  console.log("\n[3/3] Registering agent identity and minting HTS NFT…");

  // Dynamic import so that lib/db is evaluated only after dotenv has run
  const { db } = await import("../lib/db");
  const { users, agents, agentIdentities } = await import("../lib/db/schema");
  const { eq } = await import("drizzle-orm");

  // Ensure a demo system user exists (agents require a userId FK)
  const SYSTEM_USER_ID = "system_demo_user";
  const existingUser = await db.select().from(users).where(eq(users.id, SYSTEM_USER_ID)).limit(1);
  if (existingUser.length === 0) {
    await db.insert(users).values({
      id: SYSTEM_USER_ID,
      name: "Demo (script)",
      email: "demo@hedera-x402.local",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    console.log("      Created demo system user");
  }

  // Ensure the agent row exists in `agents` (identity FK requires it)
  const existingAgent = await db.select().from(agents).where(eq(agents.id, AGENT_ID)).limit(1);
  if (existingAgent.length === 0) {
    await db.insert(agents).values({
      id: AGENT_ID,
      userId: SYSTEM_USER_ID,
      name: AGENT_NAME,
      description: `${AGENT_NAME} — created by register-demo-agent script`,
      visibility: "public",
      apiIds: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    console.log("      Created agent record");
  }

  // Check if identity already exists in DB
  const existing = await db
    .select()
    .from(agentIdentities)
    .where(eq(agentIdentities.agentId, AGENT_ID))
    .limit(1);

  const evmAddress = operatorEvmAddress();

  const agentCard = {
    name: AGENT_NAME,
    description: `${AGENT_NAME} — registered via register-demo-agent script`,
    version: "1.0.0",
    capabilities: ["data-fetch", "x402-payment"],
    protocols: ["x402", "http"],
    supportedNetworks: [NETWORK],
    owner: {
      address: evmAddress,
      publicKey: evmAddress, // placeholder
    },
  };

  let tokenAddress: string;
  let mintTxHash: string;

  if (existing.length > 0 && existing[0].tokenAddress) {
    console.log("      Identity already registered and minted — skipping.");
    tokenAddress = existing[0].tokenAddress;
    mintTxHash = existing[0].mintTransactionHash || "";
  } else {
    // Mint the HTS NFT.
    // HTS NFT metadata is limited to 100 bytes, so we store a compact payload.
    // The full agent card lives in the database; the NFT just anchors identity on-chain.
    const compactMeta = JSON.stringify({ id: AGENT_ID, n: AGENT_NAME });
    // Truncate to 100 bytes if the id/name are very long
    const metadata = Buffer.byteLength(compactMeta, "utf-8") <= 100
      ? compactMeta
      : JSON.stringify({ id: AGENT_ID.slice(0, 40) });

    const isMainnet = NETWORK === "hedera-mainnet";
    const client = isMainnet ? Client.forMainnet() : Client.forTestnet();
    const operatorKey = getPrivateKeyFromString(OPERATOR_KEY!);
    client.setOperator(OPERATOR_ID!, operatorKey);

    let mintTx = await new TokenMintTransaction()
      .setTokenId(TokenId.fromString(htsTokenId))
      .addMetadata(Buffer.from(metadata, "utf-8"))
      .freezeWith(client);

    // Always sign with operator key
    mintTx = await mintTx.sign(operatorKey);

    // Also sign with admin key if it exists and is different from operator key
    const adminKeyStr = process.env.HEDERA_ADMIN_PRIVATE_KEY;
    if (adminKeyStr && adminKeyStr !== OPERATOR_KEY) {
      try {
        const adminKey = getPrivateKeyFromString(adminKeyStr);
        mintTx = await mintTx.sign(adminKey);
      } catch {
        // If admin key parsing fails, proceed without it
      }
    }

    const response = await mintTx.execute(client);
    const receipt = await response.getReceipt(client);

    if (!receipt.serials || receipt.serials.length === 0) {
      throw new Error("Failed to mint NFT: no serial number in receipt");
    }

    const serialNumber = BigInt(receipt.serials[0].toString());
    const txId = response.transactionId?.toString() ?? "";

    tokenAddress = `${htsTokenId}:${serialNumber.toString()}`;
    mintTxHash = txId;

    if (existing.length > 0) {
      // Identity in DB but no NFT yet — update it
      await db
        .update(agentIdentities)
        .set({
          tokenAddress,
          mintTransactionHash: mintTxHash,
          updatedAt: new Date(),
        })
        .where(eq(agentIdentities.agentId, AGENT_ID));
      console.log(`      ✅ Updated existing identity with NFT data`);
    } else {
      // Create new identity record
      const identityId = `identity_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
      await db.insert(agentIdentities).values({
        id: identityId,
        agentId: AGENT_ID,
        agentCard,
        tokenAddress,
        mintTransactionHash: mintTxHash,
        verified: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      });
      console.log(`      ✅ Created new identity record`);
    }

    const [, serial] = tokenAddress.split(":");
    console.log(`      Token ID:  ${htsTokenId}`);
    console.log(`      Serial:    #${serial}`);
    console.log(
      `      HashScan: https://hashscan.io/${NETWORK_SHORT}/token/${htsTokenId}/instance/${serial}`
    );
    console.log(`      Mint Tx:  ${mintTxHash}`);
  }

  // ── Summary ──────────────────────────────────────────────────────────────

  console.log("\n==========================================================");
  console.log(" ✅ Done! Add these variables to your .env.local:");
  console.log("==========================================================\n");
  console.log(`HTS_IDENTITY_TOKEN_ID=${htsTokenId}`);
  console.log(`HCS_REPUTATION_TOPIC_ID=${hcsTopicId}`);
  console.log(`NEXT_PUBLIC_DEMO_AGENT_ID=${AGENT_ID}`);
  console.log();
  console.log(
    "Then restart your dev server and open /demo — the HTS Identity Passport\n" +
      "and HCS Live Trust Feed panels will show live on-chain data for this agent."
  );
  console.log();
}

main().catch((err) => {
  console.error("\n❌ Error:", err?.message || err);
  process.exit(1);
});
