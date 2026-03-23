/**
 * Agent Wallet Storage — Hedera
 * One Hedera account (wallet) per agent with encrypted private key storage.
 */

import { db, agentWallets, type AgentWallet, type NewAgentWallet } from "@/lib/db";
import { eq } from "drizzle-orm";
import {
  getHederaClient,
  getAccountBalance,
  createHederaAccount,
  fundFromFaucet,
  formatHbar,
} from "@/lib/hedera-utils";
import { encryptPrivateKey, decryptPrivateKey } from "@/lib/encryption";

// ─── Wallet Generation ────────────────────────────────────────────────────

/**
 * Generate a new Hedera account and return its credentials.
 * Calls AccountCreateTransaction on-chain — the operator pays the fee.
 */
export async function generateWallet(network: string = "hedera-testnet") {
  return createHederaAccount(1, network); // seed with 1 HBAR
}

// ─── Wallet CRUD ──────────────────────────────────────────────────────────

/**
 * Create a wallet for an agent (called when creating a new agent).
 */
export async function createAgentWallet(
  agentId: string
): Promise<{ address: string; publicKey: string }> {
  // Return existing wallet if already created
  const [existing] = await db
    .select()
    .from(agentWallets)
    .where(eq(agentWallets.agentId, agentId))
    .limit(1);

  if (existing) {
    return { address: existing.walletAddress, publicKey: existing.publicKey };
  }

  const network =
    process.env.HEDERA_NETWORK || "hedera-testnet";

  // Create the Hedera account on-chain
  const wallet = await generateWallet(network);

  // Encrypt private key before persisting
  const encrypted = encryptPrivateKey(wallet.privateKey);

  const walletId = `wallet_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

  await db.insert(agentWallets).values({
    id: walletId,
    agentId,
    walletAddress: wallet.accountId, // "0.0.XXXXX"
    publicKey: wallet.publicKey,
    privateKeyEncrypted: encrypted.encrypted,
    privateKeyIV: encrypted.iv,
    privateKeyTag: encrypted.tag,
  });

  console.log(`[Agent Wallet] Created Hedera wallet for agent ${agentId}: ${wallet.accountId}`);

  return { address: wallet.accountId, publicKey: wallet.publicKey };
}

/**
 * Get public wallet info for an agent.
 */
export async function getAgentWalletPublic(
  agentId: string
): Promise<{ address: string; publicKey: string } | null> {
  const [wallet] = await db
    .select({ walletAddress: agentWallets.walletAddress, publicKey: agentWallets.publicKey })
    .from(agentWallets)
    .where(eq(agentWallets.agentId, agentId))
    .limit(1);

  if (!wallet) return null;
  return { address: wallet.walletAddress, publicKey: wallet.publicKey };
}

/**
 * Get full wallet record (server-side only).
 */
export async function getAgentWallet(agentId: string): Promise<AgentWallet | null> {
  const [wallet] = await db
    .select()
    .from(agentWallets)
    .where(eq(agentWallets.agentId, agentId))
    .limit(1);

  return wallet ?? null;
}

/**
 * Decrypt and return the agent's private key (server-side only — never send to client).
 */
export async function getAgentWalletPrivateKey(agentId: string): Promise<string> {
  const wallet = await getAgentWallet(agentId);
  if (!wallet) {
    throw new Error(`Wallet not found for agent: ${agentId}`);
  }

  try {
    return decryptPrivateKey(
      wallet.privateKeyEncrypted,
      wallet.privateKeyIV,
      wallet.privateKeyTag
    );
  } catch (error: any) {
    throw new Error(`Failed to decrypt wallet: ${error.message ?? "Unknown decryption error"}`);
  }
}

/**
 * Return both the Hedera Account ID and decrypted private key for an agent's wallet.
 * Both are required to build x402 payment transactions.
 */
export async function getAgentWalletCredentials(
  agentId: string
): Promise<{ accountId: string; privateKey: string }> {
  const wallet = await getAgentWallet(agentId);
  if (!wallet) {
    throw new Error(`Wallet not found for agent: ${agentId}`);
  }

  try {
    const privateKey = decryptPrivateKey(
      wallet.privateKeyEncrypted,
      wallet.privateKeyIV,
      wallet.privateKeyTag
    );
    return { accountId: wallet.walletAddress, privateKey };
  } catch (error: any) {
    throw new Error(`Failed to decrypt wallet: ${error.message ?? "Unknown decryption error"}`);
  }
}

// ─── Balance ──────────────────────────────────────────────────────────────

/**
 * Get the HBAR balance of an agent's wallet.
 */
export async function getAgentWalletBalance(agentId: string): Promise<{
  balanceHBAR: string;
  balanceTinybars: string;
  address: string | null;
  publicKey: string | null;
}> {
  const wallet = await getAgentWallet(agentId);

  if (!wallet) {
    return { balanceHBAR: "0.00000000 HBAR", balanceTinybars: "0", address: null, publicKey: null };
  }

  try {
    const network = process.env.HEDERA_NETWORK || "hedera-testnet";
    const tinybars = await getAccountBalance(wallet.walletAddress, network);

    return {
      balanceHBAR: formatHbar(tinybars),
      balanceTinybars: tinybars,
      address: wallet.walletAddress,
      publicKey: wallet.publicKey,
    };
  } catch (error: any) {
    if (
      error.message?.includes("Account not found") ||
      error.message?.includes("not found")
    ) {
      return {
        balanceHBAR: "0.00000000 HBAR",
        balanceTinybars: "0",
        address: wallet.walletAddress,
        publicKey: wallet.publicKey,
      };
    }
    console.error("[Agent Wallet] Error fetching balance:", error);
    return {
      balanceHBAR: "0.00000000 HBAR",
      balanceTinybars: "0",
      address: wallet.walletAddress,
      publicKey: wallet.publicKey,
    };
  }
}

// ─── Faucet ───────────────────────────────────────────────────────────────

/**
 * Fund an agent's wallet from the testnet faucet (operator → agent transfer).
 */
export async function fundAgentWalletFromFaucet(
  agentId: string
): Promise<{ success: boolean; txId?: string; error?: string }> {
  const wallet = await getAgentWallet(agentId);
  if (!wallet) {
    return { success: false, error: "Agent wallet not found" };
  }

  const network = process.env.HEDERA_NETWORK || "hedera-testnet";

  if (network === "hedera-mainnet") {
    return { success: false, error: "Faucet is only available on testnet" };
  }

  return fundFromFaucet(wallet.walletAddress, 10, network);
}

// ─── Deletion ─────────────────────────────────────────────────────────────

/**
 * Delete an agent wallet (called when agent is deleted).
 */
export async function deleteAgentWallet(agentId: string): Promise<boolean> {
  const result = await db
    .delete(agentWallets)
    .where(eq(agentWallets.agentId, agentId))
    .returning();

  return result.length > 0;
}
