/**
 * Agent Wallet Utilities — Hedera
 * Wallet generation and balance management for agents using @hashgraph/sdk
 */

import { getHederaClient, getAccountBalance, formatHbar, createHederaAccount } from "../hedera-utils";

export interface WalletInfo {
  address: string;   // Hedera AccountId string ("0.0.XXXXX")
  balance: string;   // In tinybars
  balanceHBAR: string; // Formatted HBAR string
}

/**
 * Generate a new Hedera wallet (account) for an agent.
 * Creates the account on-chain via AccountCreateTransaction.
 * The operator (configured via HEDERA_OPERATOR_ID/KEY) pays the creation fee
 * and seeds the account with an initial HBAR balance.
 */
export async function generateAgentWallet(
  network: string = "hedera-testnet"
): Promise<{ accountId: string; privateKey: string; publicKey: string }> {
  const wallet = await createHederaAccount(1, network); // seed with 1 HBAR
  return {
    accountId: wallet.accountId,
    privateKey: wallet.privateKey,
    publicKey: wallet.publicKey,
  };
}

/**
 * Get wallet balance.
 */
export async function getWalletBalance(
  accountIdStr: string,
  network: string = "hedera-testnet"
): Promise<WalletInfo> {
  const balanceTinybars = await getAccountBalance(accountIdStr, network);
  return {
    address: accountIdStr,
    balance: balanceTinybars,
    balanceHBAR: formatHbar(balanceTinybars),
  };
}

/**
 * Check if wallet has sufficient balance for a transaction (in tinybars).
 */
export async function hasSufficientBalance(
  accountIdStr: string,
  requiredTinybars: string,
  network: string = "hedera-testnet"
): Promise<boolean> {
  const { balance } = await getWalletBalance(accountIdStr, network);
  return BigInt(balance) >= BigInt(requiredTinybars);
}

/**
 * Fund account from testnet faucet (operator → agent transfer).
 */
export async function fundFromFaucet(
  accountIdStr: string,
  amountHbar: number = 10,
  network: string = "hedera-testnet"
): Promise<boolean> {
  const { fundFromFaucet: hederaFaucet } = await import("../hedera-utils");
  const result = await hederaFaucet(accountIdStr, amountHbar, network);
  return result.success;
}
