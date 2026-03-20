"use client";

/**
 * WalletProvider — Hedera
 * Simple context provider for the admin's Hedera AccountId.
 * The browser wallet adapter has been replaced; Hedera wallet
 * connection is handled directly via AccountId input in the admin UI.
 */

export function WalletProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
