/**
 * ERC-8004 Identity Registry
 * Manages on-chain agent identities using Hedera EVM (ERC-8004)
 */

import { eq } from 'drizzle-orm';
import type { HederaSigner } from '@/lib/erc8004/chain/types';
import { db } from '@/lib/db';
import { agentIdentities, agents } from '@/lib/db/schema';
import type { 
  AgentCard, 
  AgentIdentity, 
  RegisterIdentityRequest, 
  RegisterIdentityResponse,
  ERC8004Config,
} from '../types';
import { resolveERC8004Config } from '../types';
import { createAgentCard, validateAgentCard, generateMetadataUri } from './agent-card';

/**
 * Generate unique ID for identity records
 */
function generateIdentityId(): string {
  return `identity_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * ERC-8004 Identity Registry
 * Manages agent identities with optional on-chain NFT minting
 */
export class IdentityRegistry {
  private network: string;
  private config: ERC8004Config;

  constructor(config?: Partial<ERC8004Config>) {
    this.config = resolveERC8004Config(config);
    this.network = this.config.network || 'hedera-testnet';
  }

  /**
   * Register a new agent identity
   */
  async registerIdentity(
    request: RegisterIdentityRequest
  ): Promise<RegisterIdentityResponse> {
    // Validate agent card
    const validation = validateAgentCard(request.agentCard);
    if (!validation.valid) {
      throw new Error(`Invalid agent card: ${validation.errors.map(e => e.message).join(', ')}`);
    }

    // Check if agent exists
    const agentResult = await db
      .select()
      .from(agents)
      .where(eq(agents.id, request.agentId))
      .limit(1);

    if (agentResult.length === 0) {
      throw new Error(`Agent not found: ${request.agentId}`);
    }

    // Check if identity already exists
    const existingIdentity = await db
      .select()
      .from(agentIdentities)
      .where(eq(agentIdentities.agentId, request.agentId))
      .limit(1);

    if (existingIdentity.length > 0) {
      throw new Error(`Identity already exists for agent: ${request.agentId}`);
    }

    // Create identity record
    const identityId = generateIdentityId();
    const now = new Date();

    const [created] = await db.insert(agentIdentities).values({
      id: identityId,
      agentId: request.agentId,
      agentCard: request.agentCard,
      verified: false,
      createdAt: now,
      updatedAt: now,
    }).returning();

    const identity: AgentIdentity = {
      id: created.id,
      agentId: created.agentId,
      walletAddress: request.agentCard.owner.address,
      agentCard: created.agentCard,
      verified: created.verified || false,
      createdAt: created.createdAt,
      updatedAt: created.updatedAt,
    };

    return {
      identity,
    };
  }

  /**
   * Mint/register identity on-chain via ERC-8004 IdentityRegistry contract (requires signer)
   */
  async mintIdentityOnChain(
    agentId: string,
    signer: HederaSigner
  ): Promise<{ tokenAddress: string; transactionHash: string }> {
    const { createOnChainProvider } = await import('@/lib/erc8004/chain/types');
    const provider = createOnChainProvider({
      enabled: true,
      network: this.network,
    });

    // Get identity from database
    const identity = await this.resolveIdentity(agentId);
    if (!identity) {
      throw new Error(`Identity not found for agent: ${agentId}`);
    }

    const result = await provider.mintIdentity(agentId, identity.agentCard, signer);

    // Update database with on-chain info
    await db
      .update(agentIdentities)
      .set({
        tokenAddress: result.tokenAddress,
        mintTransactionHash: result.txHash,
        updatedAt: new Date(),
      })
      .where(eq(agentIdentities.agentId, agentId));

    return {
      tokenAddress: result.tokenAddress,
      transactionHash: result.txHash,
    };
  }

  /**
   * Resolve agent identity by agent ID
   */
  async resolveIdentity(agentId: string): Promise<AgentIdentity | null> {
    const result = await db
      .select()
      .from(agentIdentities)
      .where(eq(agentIdentities.agentId, agentId))
      .limit(1);

    if (result.length === 0) {
      return null;
    }

    const record = result[0];
    return {
      id: record.id,
      agentId: record.agentId,
      walletAddress: record.agentCard.owner.address,
      tokenAddress: record.tokenAddress || undefined,
      tokenId: record.tokenId || undefined,
      mintTransactionHash: record.mintTransactionHash || undefined,
      agentCard: record.agentCard,
      verified: record.verified || false,
      verifiedAt: record.verifiedAt || undefined,
      verifiedBy: record.verifiedBy || undefined,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }

  /**
   * Resolve identity by wallet address
   */
  async resolveIdentityByAddress(walletAddress: string): Promise<AgentIdentity | null> {
    // Query all identities and filter by owner address in agentCard
    const results = await db.select().from(agentIdentities);
    
    for (const record of results) {
      if (record.agentCard.owner.address === walletAddress) {
        return {
          id: record.id,
          agentId: record.agentId,
          walletAddress: record.agentCard.owner.address,
          tokenAddress: record.tokenAddress || undefined,
          tokenId: record.tokenId || undefined,
          mintTransactionHash: record.mintTransactionHash || undefined,
          agentCard: record.agentCard,
          verified: record.verified || false,
          verifiedAt: record.verifiedAt || undefined,
          verifiedBy: record.verifiedBy || undefined,
          createdAt: record.createdAt,
          updatedAt: record.updatedAt,
        };
      }
    }
    
    return null;
  }

  /**
   * Update agent card metadata
   */
  async updateAgentCard(
    agentId: string,
    updates: Partial<Omit<AgentCard, 'owner' | 'version'>>
  ): Promise<AgentIdentity> {
    const existing = await this.resolveIdentity(agentId);
    if (!existing) {
      throw new Error(`Identity not found for agent: ${agentId}`);
    }

    const updatedCard: AgentCard = {
      ...existing.agentCard,
      ...updates,
      // Preserve owner and version
      owner: existing.agentCard.owner,
      version: existing.agentCard.version,
    };

    // Validate updated card
    const validation = validateAgentCard(updatedCard);
    if (!validation.valid) {
      throw new Error(`Invalid agent card: ${validation.errors.map(e => e.message).join(', ')}`);
    }

    const [updated] = await db
      .update(agentIdentities)
      .set({
        agentCard: updatedCard,
        updatedAt: new Date(),
      })
      .where(eq(agentIdentities.agentId, agentId))
      .returning();

    return {
      ...existing,
      agentCard: updated.agentCard,
      updatedAt: updated.updatedAt,
    };
  }

  /**
   * Verify an agent's identity (admin function)
   * If identity is not minted on-chain, mints it first using agentWalletSigner
   * Then verifies on-chain using adminSigner if provided
   * Returns the identity with optional on-chain transaction hashes
   */
  async verifyIdentity(
    agentId: string,
    verifiedBy: string,
    adminSigner?: HederaSigner,
    agentWalletSigner?: HederaSigner
  ): Promise<{ identity: AgentIdentity; mintTxHash?: string; verifyTxHash?: string }> {
    const existing = await this.resolveIdentity(agentId);
    if (!existing) {
      throw new Error(`Identity not found for agent: ${agentId}`);
    }

    const now = new Date();
    let mintTxHash: string | undefined;
    let verifyTxHash: string | undefined;
    
    // Mint on-chain if not already minted
    if (!existing.tokenAddress && (adminSigner || agentWalletSigner)) {
      try {
        const mintSigner = adminSigner || agentWalletSigner!;
        console.log(`[IdentityRegistry] Minting identity on-chain for agent ${agentId}...`);
        const mintResult = await this.mintIdentityOnChain(agentId, mintSigner);
        mintTxHash = mintResult.transactionHash;
        console.log(`[IdentityRegistry] Minted identity on-chain, tx: ${mintTxHash}`);

        const refreshed = await this.resolveIdentity(agentId);
        if (refreshed?.tokenAddress) {
          existing.tokenAddress = refreshed.tokenAddress;
        }
      } catch (error: any) {
        console.error(`[IdentityRegistry] Failed to mint identity on-chain:`, error.message || error);
        throw new Error(`Failed to mint identity on-chain: ${error.message || error}`);
      }
    }
    
    // Verify on-chain if minted and admin signer provided
    if (existing.tokenAddress && adminSigner) {
      try {
        const result = await this.verifyIdentityOnChain(existing.tokenAddress, adminSigner);
        verifyTxHash = result.transactionHash;
        console.log(`[IdentityRegistry] Verified on-chain, tx: ${verifyTxHash}`);
      } catch (error: any) {
        console.error(`[IdentityRegistry] Failed to verify on-chain:`, error.message || error);
        throw new Error(`On-chain verification failed: ${error.message || error}`);
      }
    }

    // Update database verification status
    const [updated] = await db
      .update(agentIdentities)
      .set({
        verified: true,
        verifiedAt: now,
        verifiedBy,
        updatedAt: now,
      })
      .where(eq(agentIdentities.agentId, agentId))
      .returning();

    // Refresh identity to get latest tokenAddress if it was just minted
    const finalIdentity = await this.resolveIdentity(agentId);
    if (!finalIdentity) {
      throw new Error(`Identity not found after update for agent: ${agentId}`);
    }

    return {
      identity: {
        ...finalIdentity,
        verified: true,
        verifiedAt: now,
        verifiedBy,
        updatedAt: now,
      },
      mintTxHash,
      verifyTxHash,
    };
  }

  /**
   * Verify identity on-chain via ERC-8004 IdentityRegistry contract (requires admin signer)
   */
  async verifyIdentityOnChain(
    tokenAddress: string,
    adminSigner: HederaSigner
  ): Promise<{ transactionHash: string }> {
    const { createOnChainProvider } = await import('@/lib/erc8004/chain/types');
    const provider = createOnChainProvider({ enabled: true, network: this.network });
    const result = await provider.verifyIdentity(tokenAddress, adminSigner);
    return { transactionHash: result.txHash };
  }

  /**
   * Check if identity exists on-chain (read-only check)
   */
  async checkIdentityExistsOnChain(tokenAddress: string): Promise<boolean> {
    try {
      const { createOnChainProvider } = await import('@/lib/erc8004/chain/types');
      const provider = createOnChainProvider({ enabled: true, network: this.network });
      return provider.identityExists(tokenAddress);
    } catch {
      return false;
    }
  }

  /**
   * Delete an agent identity
   */
  async deleteIdentity(agentId: string): Promise<boolean> {
    const result = await db
      .delete(agentIdentities)
      .where(eq(agentIdentities.agentId, agentId))
      .returning();

    return result.length > 0;
  }

  /**
   * List all identities (with optional filters)
   */
  async listIdentities(options?: {
    verified?: boolean;
    limit?: number;
  }): Promise<AgentIdentity[]> {
    let query = db.select().from(agentIdentities);

    if (options?.verified !== undefined) {
      query = query.where(eq(agentIdentities.verified, options.verified)) as typeof query;
    }

    const results = await query.limit(options?.limit || 100);

    return results.map(record => ({
      id: record.id,
      agentId: record.agentId,
      walletAddress: record.agentCard.owner.address,
      tokenAddress: record.tokenAddress || undefined,
      tokenId: record.tokenId || undefined,
      mintTransactionHash: record.mintTransactionHash || undefined,
      agentCard: record.agentCard,
      verified: record.verified || false,
      verifiedAt: record.verifiedAt || undefined,
      verifiedBy: record.verifiedBy || undefined,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    }));
  }
}

