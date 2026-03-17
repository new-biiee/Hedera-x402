/**
 * ERC-8004: Hedera Agent Trust Layer Protocol
 * 
 * A Hedera-native implementation of ERC-8004, providing:
 * - Identity Registry: NFT-based agent identities with Agent Cards
 * - Reputation Registry: On-chain attestations and trust scoring
 * - Validation Registry: Task validation with cryptographic proofs
 * 
 * Integrated with x402 payment protocol for trusted agent transactions.
 * 
 * ## Storage Options
 * 
 * ERC-8004 v2.0 supports flexible storage:
 * - **memory**: In-memory storage (default, no database required)
 * - **database**: PostgreSQL via Drizzle ORM
 * - **custom**: User-provided storage providers
 * 
 * ## Usage
 * 
 * ### SDK Usage (recommended for package consumers)
 * ```typescript
 * import { createERC8004Client } from 'hedera-x402/erc8004';
 * 
 * const client = await createERC8004Client();
 * const { identity } = await client.identity.register({...});
 * ```
 * 
 * ### Direct Registry Usage (for server-side with database)
 * ```typescript
 * import { IdentityRegistry, ReputationRegistry } from '@/lib/erc8004';
 * 
 * const identityRegistry = new IdentityRegistry({ storageType: 'database' });
 * ```
 * 
 * @packageDocumentation
 */

// Types
export * from './types';

// Identity Registry (legacy, uses database directly)
export { IdentityRegistry } from './identity/registry';
export { createAgentCard, validateAgentCard } from './identity/agent-card';

// Reputation Registry (legacy, uses database directly)
export { ReputationRegistry } from './reputation/registry';
export { calculateTrustLevel, getTrustLevelLabel } from './reputation/scoring';

// Validation Registry (legacy, uses database directly)
export { ValidationRegistry } from './validation/registry';

// Storage Providers (v2.0)
export {
  createStorage,
  createInMemoryStorage,
  createPostgresStorage,
} from './storage';

export type {
  IdentityStorageProvider,
  ReputationStorageProvider,
  ValidationStorageProvider,
  ERC8004StorageProvider,
  StorageConfig,
} from './storage/types';

// On-Chain Providers (v2.0)
export {
  createOnChainProvider,
  NullOnChainProvider,
  HederaOnChainProvider,
} from './chain';

export type {
  OnChainProvider,
  MintIdentityResult,
  VerifyIdentityResult,
  AttestationResult,
} from './chain/types';

// Constants
export const ERC8004_VERSION = '2.0.0';
export const ERC8004_PROTOCOL = 'erc8004';
















