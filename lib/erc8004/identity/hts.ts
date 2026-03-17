/**
 * HTS Identity Helpers
 *
 * Utilities for checking and querying HTS-minted agent identity NFTs
 * via the Hedera mirror node. No Solidity contracts required.
 */

import { getNFTInfo, MIRROR_BASE, normaliseNetwork } from "@/lib/hedera-utils";
import type { NFTInfo } from "@/lib/hedera-utils";

export { NFTInfo };

export interface HTSAgentMetadata {
  agentId: string;
  name: string;
  capabilities: string[];
  walletAddress: string;
  mintedAt: number;
}

/**
 * Check whether an HTS NFT identity exists and is currently held by an account.
 */
export async function htsIdentityExists(
  tokenId: string,
  serialNumber: bigint,
  network: string = "hedera-testnet"
): Promise<boolean> {
  const info = await getNFTInfo(tokenId, serialNumber, network);
  return info !== null && !!info.accountId;
}

/**
 * Parse the NFT metadata JSON into a structured agent metadata object.
 */
export function parseAgentMetadata(
  rawMetadata: string
): HTSAgentMetadata | null {
  try {
    return JSON.parse(rawMetadata) as HTSAgentMetadata;
  } catch {
    return null;
  }
}

/**
 * Resolve the serial number for a given agentId by scanning NFT metadata.
 * Uses the mirror node to list all NFTs for the collection and find the match.
 * Returns null if not found.
 */
export async function resolveAgentSerial(
  tokenId: string,
  agentId: string,
  network: string = "hedera-testnet"
): Promise<bigint | null> {
  const base = MIRROR_BASE[normaliseNetwork(network)] ?? MIRROR_BASE["hedera-testnet"];

  let nextUrl: string | null =
    `${base}/api/v1/tokens/${tokenId}/nfts?limit=100&order=asc`;

  while (nextUrl) {
    const res: Response = await fetch(nextUrl, {
      headers: { Accept: "application/json" },
      next: { revalidate: 0 },
    } as RequestInit);

    if (!res.ok) return null;

    const data: any = await res.json();
    const nfts: any[] = data.nfts ?? [];

    for (const nft of nfts) {
      try {
        const rawMetadata = Buffer.from(nft.metadata ?? "", "base64").toString("utf-8");
        const meta = parseAgentMetadata(rawMetadata);
        if (meta?.agentId === agentId) {
          return BigInt(nft.serial_number);
        }
      } catch {
        // continue
      }
    }

    nextUrl = data.links?.next ? `${base}${data.links.next}` : null;
  }

  return null;
}

/**
 * Get all NFT holders for a given token — useful for listing verified agents.
 */
export async function listIdentityHolders(
  tokenId: string,
  network: string = "hedera-testnet"
): Promise<Array<{ accountId: string; serialNumber: bigint; metadata: HTSAgentMetadata | null }>> {
  const base = MIRROR_BASE[normaliseNetwork(network)] ?? MIRROR_BASE["hedera-testnet"];
  const holders: Array<{
    accountId: string;
    serialNumber: bigint;
    metadata: HTSAgentMetadata | null;
  }> = [];

  let nextUrl: string | null =
    `${base}/api/v1/tokens/${tokenId}/nfts?limit=100&order=asc`;

  while (nextUrl) {
    const res: Response = await fetch(nextUrl, {
      headers: { Accept: "application/json" },
      next: { revalidate: 0 },
    } as RequestInit);

    if (!res.ok) break;

    const data: any = await res.json();
    const nfts: any[] = data.nfts ?? [];

    for (const nft of nfts) {
      let metadata: HTSAgentMetadata | null = null;
      try {
        const raw = Buffer.from(nft.metadata ?? "", "base64").toString("utf-8");
        metadata = parseAgentMetadata(raw);
      } catch {
        // continue
      }

      holders.push({
        accountId: nft.account_id ?? "",
        serialNumber: BigInt(nft.serial_number ?? 0),
        metadata,
      });
    }

    nextUrl = data.links?.next ? `${base}${data.links.next}` : null;
  }

  return holders;
}
