/**
 * hedera-x402 - ERC-8004 Agent Trust Layer SDK
 * 
 * A production-ready SDK for implementing ERC-8004 (Hedera Agent Trust Layer Protocol).
 * Provides flexible storage options (memory/database) and optional on-chain integration.
 * 
 * @packageDocumentation
 * 
 * @example Quick Start
 * ```typescript
 * import { createERC8004Client } from 'hedera-x402/erc8004';
 * 
 * // Create client with defaults (memory storage, no on-chain)
 * const client = await createERC8004Client();
 * 
 * // Register an agent identity
 * const { identity } = await client.identity.register({
 *   agentId: 'my-agent',
 *   agentCard: {
 *     name: 'My Agent',
 *     description: 'A helpful AI agent',
 *     version: '1.0.0',
 *     capabilities: ['payment', 'data-fetch'],
 *     protocols: ['x402', 'http'],
 *     supportedNetworks: ['hedera-testnet'],
 *     owner: { address: '0x...', publicKey: '0x...' },
 *   },
 * });
 * 
 * // Submit feedback
 * await client.reputation.submitFeedback({
 *   agentId: 'my-agent',
 *   clientAddress: '0x...',
 *   overallScore: 5,
 *   paymentHash: '0x...',
 * });
 * 
 * // Get reputation
 * const reputation = await client.reputation.getReputation('my-agent');
 * console.log(`Trust Level: ${reputation?.trustLevel}`);
 * ```
 */

// Main client and factory
export {
  ERC8004Client,
  IdentityClient,
  ReputationClient,
  ValidationClient,
  createERC8004Client,
} from './client';

export type { ERC8004ClientOptions } from './client';

// Types re-exported for convenience
export {
  TrustLevel,
  type AgentCard,
  type AgentIdentity,
  type RegisterIdentityRequest,
  type RegisterIdentityResponse,
  type FeedbackSubmission,
  type FeedbackRecord,
  type AgentReputationScore,
  type TaskValidationRequest,
  type TaskValidation,
  type ValidationResult,
  type ERC8004Config,
  type ValidationType,
  type ValidationStatus,
  type StorageType,
} from '../../lib/erc8004/types';

// Configuration helpers
export {
  resolveERC8004Config,
  DEFAULT_ERC8004_CONFIG,
} from '../../lib/erc8004/types';

// Agent card utilities
export {
  createAgentCard,
  validateAgentCard,
} from '../../lib/erc8004/identity/agent-card';

// Scoring utilities
export {
  calculateTrustLevel,
  getTrustLevelLabel,
} from '../../lib/erc8004/reputation/scoring';

// Storage providers (for advanced use cases)
export type {
  IdentityStorageProvider,
  ReputationStorageProvider,
  ValidationStorageProvider,
  ERC8004StorageProvider,
  StorageConfig,
} from '../../lib/erc8004/storage/types';

export {
  createStorage,
  createInMemoryStorage,
} from '../../lib/erc8004/storage';

// On-chain providers (for advanced use cases)
export type {
  OnChainProvider,
  MintIdentityResult,
  VerifyIdentityResult,
  AttestationResult,
} from '../../lib/erc8004/chain/types';

export {
  NullOnChainProvider,
  HederaOnChainProvider,
  createOnChainProvider,
} from '../../lib/erc8004/chain';

// Version
export const ERC8004_VERSION = '2.0.0';
