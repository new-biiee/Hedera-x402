import {
  Client,
  PrivateKey,
  AccountId,
  AccountBalanceQuery,
  AccountCreateTransaction,
  TransferTransaction,
  Hbar,
  HbarUnit,
  TransactionId,
  AccountBalance,
  // HCS
  TopicCreateTransaction,
  TopicMessageSubmitTransaction,
  TopicId,
  // HTS
  TokenCreateTransaction,
  TokenMintTransaction,
  TokenAssociateTransaction,
  TokenType,
  TokenSupplyType,
  CustomRoyaltyFee,
  CustomFixedFee,
  NftId,
  TokenId,
} from "@hashgraph/sdk";

const clientCache = new Map<string, Client>();

export function getHederaClient(network: string = "hedera-testnet"): Client {
  const cacheKey = network;
  if (clientCache.has(cacheKey)) {
    return clientCache.get(cacheKey)!;
  }

  const operatorId = process.env.HEDERA_OPERATOR_ID;
  const operatorKey = process.env.HEDERA_OPERATOR_KEY;

  let client: Client;

  const isMainnet =
    network === "hedera-mainnet" || network === "mainnet";

  if (isMainnet) {
    client = Client.forMainnet();
  } else {
    client = Client.forTestnet();
  }

  if (operatorId && operatorKey) {
    // Use ECDSA for EVM-compatible hex keys (0x-prefixed or 64-char hex),
    // otherwise fall back to DER / ED25519 format.
    const isEcdsaHex =
      /^(0x)?[0-9a-fA-F]{64}$/.test(operatorKey.trim());
    const pk = isEcdsaHex
      ? PrivateKey.fromStringECDSA(operatorKey)
      : PrivateKey.fromStringED25519(operatorKey);
    client.setOperator(AccountId.fromString(operatorId), pk);
  }

  clientCache.set(cacheKey, client);
  return client;
}

/**
 * Normalise network string to one of the canonical Hedera forms.
 * Accepts "testnet", "mainnet", "hedera-testnet", "hedera-mainnet".
 */
export function normaliseNetwork(network: string): string {
  if (network === "mainnet" || network === "hedera-mainnet") {
    return "hedera-mainnet";
  }
  if (network.startsWith("hedera-")) {
    return network;
  }
  return `hedera-${network}`;
}

export function getPrivateKeyFromString(keyString: string): PrivateKey {
  // Detect raw ECDSA hex (64 hex chars, optionally 0x-prefixed)
  const isEcdsaHex = /^(0x)?[0-9a-fA-F]{64}$/.test(keyString.trim());
  return isEcdsaHex
    ? PrivateKey.fromStringECDSA(keyString)
    : PrivateKey.fromStringED25519(keyString);
}

/**
 * Parse an AccountId from "0.0.XXXXX" or plain numeric string.
 */
export function parseAccountId(accountIdStr: string): AccountId {
  return AccountId.fromString(accountIdStr);
}

/**
 * Convert a Hedera AccountId to its EVM-compatible 0x address.
 * Useful for calling Solidity contracts on Hedera EVM.
 */
export function accountIdToEvmAddress(accountId: AccountId | string): string {
  const id =
    typeof accountId === "string"
      ? AccountId.fromString(accountId)
      : accountId;
  return id.toSolidityAddress();
}

/**
 * Get HBAR balance of an account.
 */
export async function getAccountBalance(
  accountIdStr: string,
  network: string = "hedera-testnet"
): Promise<string> {
  try {
    const client = getHederaClient(network);
    const accountId = AccountId.fromString(accountIdStr);
    const balance: AccountBalance = await new AccountBalanceQuery()
      .setAccountId(accountId)
      .execute(client);

    return balance.hbars.toTinybars().toString();
  } catch (error) {
    console.error("[hedera-utils] Error getting account balance:", error);
    return "0";
  }
}

/**
 * Format tinybars as an HBAR display string.
 */
export function formatHbar(tinybars: string | number | bigint): string {
  const tb = BigInt(tinybars.toString());
  const hbar = Number(tb) / 100_000_000;
  return `${hbar.toFixed(8)} HBAR`;
}

export interface CreatedWallet {
  /** Hedera AccountId string (e.g. "0.0.12345") */
  accountId: string;
  /** ED25519 private key string (DER format) */
  privateKey: string;
  /** ED25519 public key string */
  publicKey: string;
}

export async function createHederaAccount(
  initialHbar: number = 1,
  network: string = "hedera-testnet"
): Promise<CreatedWallet> {
  const client = getHederaClient(network);

  // Generate a new ED25519 key pair
  const newKey = PrivateKey.generateED25519();

  // Create the account on-chain
  const txResponse = await new AccountCreateTransaction()
    .setKey(newKey.publicKey)
    .setInitialBalance(new Hbar(initialHbar))
    .execute(client);

  const receipt = await txResponse.getReceipt(client);

  if (!receipt.accountId) {
    throw new Error("Failed to create Hedera account: no accountId in receipt");
  }

  return {
    accountId: receipt.accountId.toString(),
    privateKey: newKey.toString(),
    publicKey: newKey.publicKey.toString(),
  };
}

/**
 * Build and sign a Hedera HBAR transfer transaction.
 * Returns the serialised bytes as a hex string — the format stored in X-PAYMENT.
 *
 * The transaction is signed by the sender's private key.
 * The facilitator can execute it without re-signing (sender already paid).
 */
export async function buildSignedTransferTx(
  senderAccountId: string,
  recipientAccountId: string,
  amountTinybars: bigint | number | string,
  privateKey: PrivateKey,
  network: string = "hedera-testnet",
  /** When set, the sponsor account pays network fees (fee delegation / sponsored tx). */
  sponsorAccountId?: string
): Promise<string> {
  const client = getHederaClient(network);
  const senderId = AccountId.fromString(senderAccountId);
  const recipientId = AccountId.fromString(recipientAccountId);
  const amount = BigInt(amountTinybars.toString());

  // Fee payer: sponsor when provided, otherwise the sender (default Hedera behaviour).
  const feePayer = sponsorAccountId
    ? AccountId.fromString(sponsorAccountId)
    : senderId;

  const tx = await new TransferTransaction()
    .addHbarTransfer(senderId, Hbar.fromTinybars((-amount).toString()))
    .addHbarTransfer(recipientId, Hbar.fromTinybars(amount.toString()))
    .setTransactionId(TransactionId.generate(feePayer))
    .setNodeAccountIds([new AccountId(3)]) // node 0.0.3 (primary testnet node)
    .freezeWith(client);

  const signed = await tx.sign(privateKey);
  return Buffer.from(signed.toBytes()).toString("hex");
}

/**
 * Deserialise a hex-encoded Hedera transaction, execute it, and return the transaction ID.
 */
export async function executeSerializedTx(
  txHex: string,
  network: string = "hedera-testnet"
): Promise<{ txId: string; success: boolean }> {
  const { Transaction } = await import("@hashgraph/sdk");
  const client = getHederaClient(network);

  const txBytes = Buffer.from(txHex, "hex");
  const tx = Transaction.fromBytes(txBytes);

  const txResponse = await tx.execute(client);
  const receipt = await txResponse.getReceipt(client);

  return {
    txId: txResponse.transactionId.toString(),
    success: receipt.status.toString() === "SUCCESS",
  };
}

/**
 * Fund an account from the Hedera testnet faucet.
 * Uses a TransferTransaction from the operator (avoids external HTTP dependency).
 * Sends 10 HBAR to the target account.
 */
export async function fundFromFaucet(
  accountIdStr: string,
  amountHbar: number = 10,
  network: string = "hedera-testnet"
): Promise<{ success: boolean; txId?: string; error?: string }> {
  if (network === "hedera-mainnet") {
    return { success: false, error: "Faucet is only available on testnet" };
  }

  try {
    const client = getHederaClient(network);
    const recipientId = AccountId.fromString(accountIdStr);

    const operatorId = process.env.HEDERA_OPERATOR_ID;
    if (!operatorId) {
      return { success: false, error: "HEDERA_OPERATOR_ID not configured" };
    }

    const txResponse = await new TransferTransaction()
      .addHbarTransfer(AccountId.fromString(operatorId), new Hbar(-amountHbar))
      .addHbarTransfer(recipientId, new Hbar(amountHbar))
      .execute(client);

    const receipt = await txResponse.getReceipt(client);

    if (receipt.status.toString() !== "SUCCESS") {
      return {
        success: false,
        error: `Faucet transfer failed: ${receipt.status.toString()}`,
      };
    }

    return { success: true, txId: txResponse.transactionId.toString() };
  } catch (error: any) {
    console.error("[hedera-utils] Faucet error:", error);
    return { success: false, error: error.message || String(error) };
  }
}

export const MIRROR_BASE: Record<string, string> = {
  "hedera-testnet": "https://testnet.mirrornode.hedera.com",
  "hedera-mainnet": "https://mainnet-public.mirrornode.hedera.com",
};

/**
 * Fetch account information from the Hedera mirror node.
 * Returns balance in tinybars.
 */
export async function getMirrorNodeBalance(
  accountIdStr: string,
  network: string = "hedera-testnet"
): Promise<{ balanceTinybars: string; exists: boolean }> {
  try {
    const base = MIRROR_BASE[normaliseNetwork(network)] ?? MIRROR_BASE["hedera-testnet"];
    const res = await fetch(`${base}/api/v1/accounts/${accountIdStr}`, {
      headers: { Accept: "application/json" },
      next: { revalidate: 0 },
    } as RequestInit);

    if (!res.ok) {
      return { balanceTinybars: "0", exists: false };
    }

    const data = await res.json();
    const balanceTinybars =
      data?.balance?.balance?.toString() ?? "0";

    return { balanceTinybars, exists: true };
  } catch {
    return { balanceTinybars: "0", exists: false };
  }
}

// ─── HCS — Hedera Consensus Service ───────────────────────────────────────

export interface HCSReputationPayload {
  agentId: string;
  clientAddress: string;
  score: number;
  paymentHash?: string;
  paymentAmount?: string;
  timestamp: number;
}

/**
 * Create a new HCS topic for reputation events.
 * Run once via scripts/create-hcs-topic.ts and store the returned TopicId
 * in HCS_REPUTATION_TOPIC_ID env var.
 */
export async function createReputationTopic(
  network: string = "hedera-testnet"
): Promise<string> {
  const client = getHederaClient(network);

  const tx = await new TopicCreateTransaction()
    .setTopicMemo("ERC-8004 Agent Reputation Audit Log")
    .execute(client);

  const receipt = await tx.getReceipt(client);

  if (!receipt.topicId) {
    throw new Error("Failed to create HCS topic: no topicId in receipt");
  }

  return receipt.topicId.toString();
}

/**
 * Submit a reputation feedback event to an HCS topic.
 * Returns the Hedera transaction ID as an attestation reference.
 */
export async function submitReputationMessage(
  topicId: string,
  payload: HCSReputationPayload,
  network: string = "hedera-testnet"
): Promise<string> {
  const client = getHederaClient(network);
  const message = JSON.stringify(payload);

  const tx = await new TopicMessageSubmitTransaction()
    .setTopicId(TopicId.fromString(topicId))
    .setMessage(message)
    .execute(client);

  const receipt = await tx.getReceipt(client);

  return tx.transactionId?.toString() ?? "";
}

/**
 * Query all reputation messages for a topic from the Hedera mirror node.
 * Optionally filter by agentId.
 */
export async function queryTopicMessages(
  topicId: string,
  agentId?: string,
  network: string = "hedera-testnet"
): Promise<HCSReputationPayload[]> {
  const base = MIRROR_BASE[normaliseNetwork(network)] ?? MIRROR_BASE["hedera-testnet"];
  const messages: HCSReputationPayload[] = [];

  let nextUrl: string | null =
    `${base}/api/v1/topics/${topicId}/messages?limit=100&order=asc`;

  while (nextUrl) {
    const res: Response = await fetch(nextUrl, {
      headers: { Accept: "application/json" },
      next: { revalidate: 0 },
    } as RequestInit);

    if (!res.ok) break;

    const data: any = await res.json();
    const items: any[] = data.messages ?? [];

    for (const item of items) {
      try {
        const decoded = Buffer.from(item.message, "base64").toString("utf-8");
        const payload = JSON.parse(decoded) as HCSReputationPayload;
        if (!agentId || payload.agentId === agentId) {
          messages.push(payload);
        }
      } catch {
        // skip malformed messages
      }
    }

    nextUrl = data.links?.next ? `${base}${data.links.next}` : null;
  }

  return messages;
}

// ─── HTS — Hedera Token Service (NFT Identity) ────────────────────────────

export interface MintedNFT {
  serialNumber: bigint;
  txId: string;
}

export interface NFTInfo {
  tokenId: string;
  serialNumber: bigint;
  accountId: string;
  metadata: string;
}

/**
 * Create an HTS NFT collection for agent identities with optional royalty fee.
 * Returns the TokenId string (e.g. "0.0.XXXXX").
 * Run once via scripts/create-hts-collection.ts.
 */
export async function createIdentityNFTCollection(
  treasuryAccountId: string,
  royaltyFeePercent: number = 0,
  network: string = "hedera-testnet"
): Promise<string> {
  const client = getHederaClient(network);

  const treasuryId = AccountId.fromString(treasuryAccountId);

  const operatorKey = process.env.HEDERA_OPERATOR_KEY;
  if (!operatorKey) throw new Error("HEDERA_OPERATOR_KEY required");
  const supplyKey = getPrivateKeyFromString(operatorKey);

  const tx = new TokenCreateTransaction()
    .setTokenName("ERC-8004 Agent Identity")
    .setTokenSymbol("AGID")
    .setTokenType(TokenType.NonFungibleUnique)
    .setSupplyType(TokenSupplyType.Infinite)
    .setTreasuryAccountId(treasuryId)
    .setSupplyKey(supplyKey.publicKey)
    .setTokenMemo("ERC-8004 Agent Identity NFT Collection");

  if (royaltyFeePercent > 0) {
    const royaltyFee = new CustomRoyaltyFee()
      .setNumerator(royaltyFeePercent)
      .setDenominator(100)
      .setFeeCollectorAccountId(treasuryId)
      .setFallbackFee(
        new CustomFixedFee().setHbarAmount(new Hbar(1))
      );
    tx.setCustomFees([royaltyFee]);
  }

  const response = await tx.execute(client);
  const receipt = await response.getReceipt(client);

  if (!receipt.tokenId) {
    throw new Error("Failed to create HTS NFT collection: no tokenId in receipt");
  }

  return receipt.tokenId.toString();
}

/**
 * Mint one NFT for an agent identity.
 * Metadata is a UTF-8 JSON blob: { agentId, name, capabilities, walletAddress }.
 */
export async function mintAgentNFT(
  tokenId: string,
  agentId: string,
  agentName: string,
  capabilities: string[],
  walletAddress: string,
  network: string = "hedera-testnet"
): Promise<MintedNFT> {
  const client = getHederaClient(network);

  const metadata = JSON.stringify({
    agentId,
    name: agentName,
    capabilities,
    walletAddress,
    mintedAt: Date.now(),
  });

  const metadataBytes = Buffer.from(metadata, "utf-8");

  const tx = await new TokenMintTransaction()
    .setTokenId(TokenId.fromString(tokenId))
    .addMetadata(metadataBytes)
    .execute(client);

  const receipt = await tx.getReceipt(client);

  if (!receipt.serials || receipt.serials.length === 0) {
    throw new Error("Failed to mint NFT: no serial number in receipt");
  }

  const serialNumber = BigInt(receipt.serials[0].toString());

  return {
    serialNumber,
    txId: tx.transactionId?.toString() ?? "",
  };
}

/**
 * Associate an HTS token with an account (required before receiving tokens/NFTs).
 */
export async function associateToken(
  accountId: string,
  tokenId: string,
  privateKey: string,
  network: string = "hedera-testnet"
): Promise<string> {
  const client = getHederaClient(network);
  const key = getPrivateKeyFromString(privateKey);

  const tx = await new TokenAssociateTransaction()
    .setAccountId(AccountId.fromString(accountId))
    .setTokenIds([TokenId.fromString(tokenId)])
    .freezeWith(client);

  const signed = await tx.sign(key);
  const response = await signed.execute(client);
  const receipt = await response.getReceipt(client);

  return response.transactionId?.toString() ?? "";
}

/**
 * Transfer an NFT from treasury to an agent's wallet.
 * Treasury must be the operator or a key-controlled account.
 */
export async function transferNFT(
  tokenId: string,
  serialNumber: bigint,
  fromAccountId: string,
  toAccountId: string,
  fromPrivateKey: string,
  network: string = "hedera-testnet"
): Promise<string> {
  const client = getHederaClient(network);
  const key = getPrivateKeyFromString(fromPrivateKey);
  const nftId = new NftId(TokenId.fromString(tokenId), Number(serialNumber));

  const tx = await new TransferTransaction()
    .addNftTransfer(nftId, AccountId.fromString(fromAccountId), AccountId.fromString(toAccountId))
    .setTransactionId(TransactionId.generate(AccountId.fromString(fromAccountId)))
    .setNodeAccountIds([new AccountId(3)])
    .freezeWith(client);

  const signed = await tx.sign(key);
  const response = await signed.execute(client);
  const receipt = await response.getReceipt(client);

  return response.transactionId?.toString() ?? "";
}

/**
 * Fetch NFT info from the Hedera mirror node.
 */
export async function getNFTInfo(
  tokenId: string,
  serialNumber: bigint,
  network: string = "hedera-testnet"
): Promise<NFTInfo | null> {
  try {
    const base = MIRROR_BASE[normaliseNetwork(network)] ?? MIRROR_BASE["hedera-testnet"];
    const res: Response = await fetch(
      `${base}/api/v1/tokens/${tokenId}/nfts/${serialNumber.toString()}`,
      { headers: { Accept: "application/json" }, next: { revalidate: 0 } } as RequestInit
    );

    if (!res.ok) return null;

    const data: any = await res.json();
    return {
      tokenId,
      serialNumber,
      accountId: data.account_id ?? "",
      metadata: data.metadata
        ? Buffer.from(data.metadata, "base64").toString("utf-8")
        : "",
    };
  } catch {
    return null;
  }
}

// ─── HTS Token Payments (USDC / stablecoins) ──────────────────────────────

/**
 * Build and sign an HTS fungible token transfer transaction.
 * Used for USDC stablecoin payments instead of HBAR.
 *
 * @param tokenId     HTS Token ID (e.g. "0.0.456858" for testnet USDC)
 * @param amount      Amount in the token's smallest unit (e.g. micro-USDC)
 */
export async function buildSignedTokenTransferTx(
  senderAccountId: string,
  recipientAccountId: string,
  tokenId: string,
  amount: bigint | number | string,
  privateKey: PrivateKey,
  network: string = "hedera-testnet",
  /** When set, the sponsor account pays network fees (fee delegation / sponsored tx). */
  sponsorAccountId?: string
): Promise<string> {
  const client = getHederaClient(network);
  const senderId = AccountId.fromString(senderAccountId);
  const recipientId = AccountId.fromString(recipientAccountId);
  const htsTokenId = TokenId.fromString(tokenId);
  const amountBig = BigInt(amount.toString());

  const amountNum = Number(amountBig.toString());

  // Fee payer: sponsor when provided, otherwise the sender (default Hedera behaviour).
  const feePayer = sponsorAccountId
    ? AccountId.fromString(sponsorAccountId)
    : senderId;

  const tx = await new TransferTransaction()
    .addTokenTransfer(htsTokenId, senderId, -amountNum)
    .addTokenTransfer(htsTokenId, recipientId, amountNum)
    .setTransactionId(TransactionId.generate(feePayer))
    .setNodeAccountIds([new AccountId(3)])
    .freezeWith(client);

  const signed = await tx.sign(privateKey);
  return Buffer.from(signed.toBytes()).toString("hex");
}
