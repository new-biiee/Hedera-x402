/**
 * Create an HTS NFT collection for ERC-8004 Agent Identity NFTs.
 *
 * Run once per environment (testnet / mainnet):
 *   npx ts-node scripts/create-hts-collection.ts
 *
 * Then add the printed Token ID to .env.local:
 *   HTS_IDENTITY_TOKEN_ID=0.0.XXXXX
 *
 * Features created:
 *  - NonFungibleUnique token type (each agent gets a unique serial)
 *  - Optional royalty fee (set HTS_ROYALTY_FEE_PERCENT env var, default 10%)
 *  - Treasury = operator account (receives royalties + holds minted NFTs)
 *  - Supply key = operator (allows future minting)
 */

import { config } from "dotenv";
config({ path: ".env.local" });
import { createIdentityNFTCollection } from "../lib/hedera-utils";

async function main() {
  const network = process.env.HEDERA_NETWORK || "hedera-testnet";

  if (!process.env.HEDERA_OPERATOR_ID || !process.env.HEDERA_OPERATOR_KEY) {
    console.error("Error: HEDERA_OPERATOR_ID and HEDERA_OPERATOR_KEY must be set in .env.local");
    process.exit(1);
  }

  const treasuryAccountId =
    process.env.HEDERA_ADMIN_ACCOUNT_ID || process.env.HEDERA_OPERATOR_ID!;

  const royaltyFeePercent = parseInt(
    process.env.HTS_ROYALTY_FEE_PERCENT || "10",
    10
  );

  console.log(`Creating HTS NFT collection on ${network}...`);
  console.log(`  Treasury:     ${treasuryAccountId}`);
  console.log(`  Royalty fee:  ${royaltyFeePercent}%`);

  const tokenId = await createIdentityNFTCollection(
    treasuryAccountId,
    royaltyFeePercent,
    network
  );

  const networkShort = network.replace("hedera-", "");
  console.log("\n✅ HTS NFT Collection created successfully!");
  console.log(`   Token ID: ${tokenId}`);
  console.log(`   HashScan: https://hashscan.io/${networkShort}/token/${tokenId}`);
  console.log(`\nAdd these to your .env.local:`);
  console.log(`   HTS_IDENTITY_TOKEN_ID=${tokenId}`);
  console.log(`   HTS_TREASURY_ACCOUNT_ID=${treasuryAccountId}`);
  console.log(`   HTS_ROYALTY_FEE_PERCENT=${royaltyFeePercent}`);
}

main().catch((err) => {
  console.error("Failed to create HTS collection:", err);
  process.exit(1);
});
