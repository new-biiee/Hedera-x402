/**
 * Create an HCS topic for ERC-8004 reputation audit logging.
 *
 * Run once per environment (testnet / mainnet):
 *   npx ts-node scripts/create-hcs-topic.ts
 *
 * Then add the printed TopicId to .env.local:
 *   HCS_REPUTATION_TOPIC_ID=0.0.XXXXX
 */

import { config } from "dotenv";
config({ path: ".env.local" });
import { createReputationTopic } from "../lib/hedera-utils";

async function main() {
  const network = process.env.HEDERA_NETWORK || "hedera-testnet";

  if (!process.env.HEDERA_OPERATOR_ID || !process.env.HEDERA_OPERATOR_KEY) {
    console.error("Error: HEDERA_OPERATOR_ID and HEDERA_OPERATOR_KEY must be set in .env.local");
    process.exit(1);
  }

  console.log(`Creating HCS reputation topic on ${network}...`);

  const topicId = await createReputationTopic(network);

  console.log("\n✅ HCS Topic created successfully!");
  console.log(`   Topic ID: ${topicId}`);
  console.log(`   HashScan: https://hashscan.io/${network.replace("hedera-", "")}/topic/${topicId}`);
  console.log(`\nAdd this to your .env.local:`);
  console.log(`   HCS_REPUTATION_TOPIC_ID=${topicId}`);
}

main().catch((err) => {
  console.error("Failed to create HCS topic:", err);
  process.exit(1);
});
