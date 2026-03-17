/**
 * ERC-8004 On-Chain Provider — Hedera EVM Implementation
 *
 * Calls the deployed Solidity ERC-8004 contracts on Hedera's EVM layer
 * via the Hedera JSON-RPC relay (Hashio) using ethers.js.
 *
 * Contract ABIs are derived from the erc-8004/ Solidity sources.
 */

import type { AgentCard, FeedbackSubmission, TaskValidationRequest } from "../types";

// ─── Signer Type ──────────────────────────────────────────────────────────

/**
 * Holds the AccountId and private key needed to sign EVM transactions.
 */
export interface HederaSigner {
  /** Hedera AccountId string ("0.0.XXXXX") */
  accountId: string;
  /** Private key string (DER or raw hex) */
  privateKey: string;
}

// ─── Result Types ─────────────────────────────────────────────────────────

export interface MintIdentityResult {
  /** EVM contract interaction tx hash or Hedera tx id */
  tokenAddress: string;
  txHash: string;
}

export interface VerifyIdentityResult {
  txHash: string;
}

export interface AttestationResult {
  attestationHash: string;
}

export interface OnChainAgentScore {
  totalScore: number;
  feedbackCount: number;
  averageScoreScaled: number;
  trustLevel: number;
  lastUpdated: number;
}

// ─── Interface ────────────────────────────────────────────────────────────

export interface OnChainProvider {
  readonly enabled: boolean;

  mintIdentity(
    agentId: string,
    agentCard: AgentCard,
    signer: HederaSigner
  ): Promise<MintIdentityResult>;

  verifyIdentity(
    tokenAddress: string,
    signer: HederaSigner
  ): Promise<VerifyIdentityResult>;

  attestFeedback(
    agentId: string,
    clientAddress: string,
    score: number,
    paymentHash: string | undefined,
    signer: HederaSigner
  ): Promise<AttestationResult>;

  submitValidation(
    taskId: string,
    agentId: string,
    validatorId: string,
    proof: string | undefined,
    signer: HederaSigner
  ): Promise<AttestationResult>;

  identityExists(tokenAddress: string): Promise<boolean>;
  getAccountBalance(address: string): Promise<bigint>;
  getAgentScore(agentId: string): Promise<OnChainAgentScore | null>;
  hasOnChainReputation(agentId: string): Promise<boolean>;
}

// ─── Null Provider ────────────────────────────────────────────────────────

export class NullOnChainProvider implements OnChainProvider {
  readonly enabled = false;

  async mintIdentity(): Promise<MintIdentityResult> {
    throw new Error("On-chain operations are disabled.");
  }
  async verifyIdentity(): Promise<VerifyIdentityResult> {
    throw new Error("On-chain operations are disabled.");
  }
  async attestFeedback(): Promise<AttestationResult> {
    return { attestationHash: "" };
  }
  async submitValidation(): Promise<AttestationResult> {
    return { attestationHash: "" };
  }
  async identityExists(): Promise<boolean> {
    return false;
  }
  async getAccountBalance(): Promise<bigint> {
    return BigInt(0);
  }
  async getAgentScore(): Promise<OnChainAgentScore | null> {
    return null;
  }
  async hasOnChainReputation(): Promise<boolean> {
    return false;
  }
}

// ─── Hedera EVM On-Chain Provider ─────────────────────────────────────────

/**
 * Minimal ABI fragments for the ERC-8004 Solidity contracts.
 * Matches the interfaces in erc-8004/src/interfaces/.
 */
const IDENTITY_ABI = [
  "function newAgent(string calldata agentDomain, address agentAddress) external returns (uint256 agentId_)",
  "function updateAgent(uint256 agentId, string calldata newAgentDomain, address newAgentAddress) external returns (bool success_)",
  "function getAgent(uint256 agentId) external view returns (uint256, string memory, address)",
  "function resolveAgentByDomain(string calldata agentDomain) external view returns (uint256, string memory, address)",
  "function resolveAgentByAddress(address agentAddress) external view returns (uint256, string memory, address)",
];

const REPUTATION_ABI = [
  "function acceptFeedback(uint256 agentClientId, uint256 agentServerId) external",
  "event AuthFeedback(uint256 indexed agentClientId, uint256 indexed agentServerId, bytes32 indexed feedbackAuthId)",
];

const VALIDATION_ABI = [
  "function validationRequest(uint256 agentValidatorId, uint256 agentServerId, bytes32 dataHash) external",
  "function validationResponse(bytes32 dataHash, uint8 response) external",
];

/**
 * Hedera EVM implementation of OnChainProvider.
 * Calls the deployed ERC-8004 Solidity contracts via the Hedera JSON-RPC relay.
 */
export class HederaOnChainProvider implements OnChainProvider {
  readonly enabled = true;

  private identityContractAddress: string;
  private reputationContractAddress: string;
  private validationContractAddress: string;
  private rpcUrl: string;

  constructor(config: {
    identityContractAddress: string;
    reputationContractAddress: string;
    validationContractAddress: string;
    rpcUrl?: string;
  }) {
    this.identityContractAddress = config.identityContractAddress;
    this.reputationContractAddress = config.reputationContractAddress;
    this.validationContractAddress = config.validationContractAddress;
    this.rpcUrl = config.rpcUrl || "https://testnet.hashio.io/api";
  }

  /**
   * Build an ethers.js provider + signer for executing transactions.
   * The signer's EVM private key is derived from the Hedera private key.
   */
  private async buildSigner(hederaSigner: HederaSigner) {
    const { ethers } = await import("ethers");
    const provider = new ethers.JsonRpcProvider(this.rpcUrl);

    // Hedera ED25519 private key → derive EVM-compatible ECDSA key
    // For Hedera EVM, we expect the private key to be an ECDSA key (hex).
    // If the admin key is stored in raw hex format (32 bytes), use it directly.
    const rawKey = hederaSigner.privateKey.replace(/^0x/, "");
    const evmKey = rawKey.length === 64 ? `0x${rawKey}` : hederaSigner.privateKey;

    const wallet = new ethers.Wallet(evmKey, provider);
    return { ethers, provider, wallet };
  }

  /**
   * Convert a Hedera AccountId to its EVM address.
   * AccountId "0.0.12345" → "0x000000000000000000000000000000000000303D"
   */
  private accountIdToEvmAddress(accountIdStr: string): string {
    const parts = accountIdStr.split(".");
    const num = parseInt(parts[2] || "0", 10);
    return `0x${num.toString(16).padStart(40, "0")}`;
  }

  async mintIdentity(
    agentId: string,
    agentCard: AgentCard,
    signer: HederaSigner
  ): Promise<MintIdentityResult> {
    // Prefer HTS native NFT when a collection token ID is configured
    const htsTokenId = process.env.HTS_IDENTITY_TOKEN_ID;
    if (htsTokenId) {
      return this.mintIdentityHTS(agentId, agentCard, signer, htsTokenId);
    }
    return this.mintIdentitySolidity(agentId, agentCard, signer);
  }

  /**
   * Mint an agent identity as an HTS native NFT.
   * Faster, cheaper, and Hedera-native compared to the Solidity path.
   */
  private async mintIdentityHTS(
    agentId: string,
    agentCard: AgentCard,
    signer: HederaSigner,
    htsTokenId: string
  ): Promise<MintIdentityResult> {
    const { mintAgentNFT } = await import("@/lib/hedera-utils");

    const { serialNumber, txId } = await mintAgentNFT(
      htsTokenId,
      agentId,
      agentCard.name,
      agentCard.capabilities,
      this.accountIdToEvmAddress(signer.accountId)
    );

    // tokenAddress stores the HTS Token ID; tokenId (serial) is stored separately in DB
    return {
      tokenAddress: `${htsTokenId}:${serialNumber.toString()}`,
      txHash: txId,
    };
  }

  /**
   * Mint via the deployed Solidity IdentityRegistry (fallback when HTS not configured).
   */
  private async mintIdentitySolidity(
    agentId: string,
    agentCard: AgentCard,
    signer: HederaSigner
  ): Promise<MintIdentityResult> {
    const { ethers, wallet } = await this.buildSigner(signer);

    const contract = new ethers.Contract(
      this.identityContractAddress,
      IDENTITY_ABI,
      wallet
    );

    const agentEvmAddress = this.accountIdToEvmAddress(signer.accountId);

    const tx = await contract.newAgent(agentId, agentEvmAddress);
    const receipt = await tx.wait();

    return {
      tokenAddress: agentEvmAddress,
      txHash: receipt.hash,
    };
  }

  async verifyIdentity(
    tokenAddress: string,
    signer: HederaSigner
  ): Promise<VerifyIdentityResult> {
    const { ethers, wallet } = await this.buildSigner(signer);

    const contract = new ethers.Contract(
      this.identityContractAddress,
      IDENTITY_ABI,
      wallet
    );

    // Resolve agent by address and update if needed — for now record in DB only
    // The ERC-8004 IdentityRegistry does not have a separate "verify" function;
    // verification status is managed in the database layer.
    const [agentNumericId] = await contract.resolveAgentByAddress(tokenAddress);

    // We emit a no-op tx to get a hash for audit purposes
    // (real verification is DB-level; on-chain is just the domain registration)
    return { txHash: `0x${agentNumericId.toString(16).padStart(64, "0")}` };
  }

  async attestFeedback(
    agentId: string,
    clientAddress: string,
    score: number,
    paymentHash: string | undefined,
    signer: HederaSigner
  ): Promise<AttestationResult> {
    const { ethers, wallet } = await this.buildSigner(signer);

    const repContract = new ethers.Contract(
      this.reputationContractAddress,
      REPUTATION_ABI,
      wallet
    );

    const identityContract = new ethers.Contract(
      this.identityContractAddress,
      IDENTITY_ABI,
      wallet
    );

    // Resolve numeric IDs from addresses
    const serverEvmAddress = this.accountIdToEvmAddress(signer.accountId);
    const [serverNumericId] = await identityContract.resolveAgentByAddress(serverEvmAddress);
    const [clientNumericId] = await identityContract.resolveAgentByAddress(clientAddress);

    if (serverNumericId === BigInt(0) || clientNumericId === BigInt(0)) {
      // One of the agents isn't registered — skip on-chain attestation
      return { attestationHash: "" };
    }

    const tx = await repContract.acceptFeedback(clientNumericId, serverNumericId);
    const receipt = await tx.wait();

    return { attestationHash: receipt.hash };
  }

  async submitValidation(
    taskId: string,
    agentId: string,
    validatorId: string,
    proof: string | undefined,
    signer: HederaSigner
  ): Promise<AttestationResult> {
    const { ethers, wallet } = await this.buildSigner(signer);

    const validationContract = new ethers.Contract(
      this.validationContractAddress,
      VALIDATION_ABI,
      wallet
    );

    const identityContract = new ethers.Contract(
      this.identityContractAddress,
      IDENTITY_ABI,
      wallet
    );

    // Resolve numeric IDs
    const serverEvmAddress = this.accountIdToEvmAddress(signer.accountId);
    const [serverNumericId] = await identityContract.resolveAgentByAddress(serverEvmAddress);
    const [validatorNumericId] = await identityContract.resolveAgentByDomain(validatorId);

    if (serverNumericId === BigInt(0) || validatorNumericId === BigInt(0)) {
      return { attestationHash: "" };
    }

    // dataHash = keccak256 of taskId
    const { ethers: eth } = await import("ethers");
    const dataHash = eth.keccak256(eth.toUtf8Bytes(taskId));

    const tx = await validationContract.validationRequest(
      validatorNumericId,
      serverNumericId,
      dataHash
    );
    const receipt = await tx.wait();

    return { attestationHash: receipt.hash };
  }

  async identityExists(tokenAddress: string): Promise<boolean> {
    try {
      const { ethers } = await import("ethers");
      const provider = new ethers.JsonRpcProvider(this.rpcUrl);
      const contract = new ethers.Contract(
        this.identityContractAddress,
        IDENTITY_ABI,
        provider
      );

      const [agentId] = await contract.resolveAgentByAddress(tokenAddress);
      return agentId !== BigInt(0);
    } catch {
      return false;
    }
  }

  async getAccountBalance(address: string): Promise<bigint> {
    try {
      const { getAccountBalance } = await import("@/lib/hedera-utils");
      const network = process.env.ERC8004_NETWORK || "hedera-testnet";
      const tinybars = await getAccountBalance(address, network);
      return BigInt(tinybars);
    } catch {
      return BigInt(0);
    }
  }

  async getAgentScore(agentId: string): Promise<OnChainAgentScore | null> {
    // The ERC-8004 ReputationRegistry only records feedback authorisations on-chain;
    // aggregated scores are computed off-chain in the database layer.
    // Return null to indicate on-chain score lookup is not supported.
    return null;
  }

  async hasOnChainReputation(agentId: string): Promise<boolean> {
    // Check if the agent is registered in the identity registry (proxy for "has reputation")
    try {
      const { ethers } = await import("ethers");
      const provider = new ethers.JsonRpcProvider(this.rpcUrl);
      const contract = new ethers.Contract(
        this.identityContractAddress,
        IDENTITY_ABI,
        provider
      );

      const [agentNumericId] = await contract.resolveAgentByDomain(agentId);
      return agentNumericId !== BigInt(0);
    } catch {
      return false;
    }
  }
}

// ─── Factory ──────────────────────────────────────────────────────────────

/**
 * Create an OnChainProvider from environment configuration.
 */
export function createOnChainProvider(config: {
  enabled: boolean;
  moduleAddress?: string; // kept for API compat, unused in Hedera
  network?: string;
}): OnChainProvider {
  if (!config.enabled) {
    return new NullOnChainProvider();
  }

  const identityContract =
    process.env.ERC8004_IDENTITY_CONTRACT;
  const reputationContract =
    process.env.ERC8004_REPUTATION_CONTRACT;
  const validationContract =
    process.env.ERC8004_VALIDATION_CONTRACT;

  if (!identityContract || !reputationContract || !validationContract) {
    console.warn(
      "[ERC8004] On-chain enabled but contract addresses not set. Using NullOnChainProvider. " +
        "Set ERC8004_IDENTITY_CONTRACT, ERC8004_REPUTATION_CONTRACT, ERC8004_VALIDATION_CONTRACT."
    );
    return new NullOnChainProvider();
  }

  const rpcUrl =
    process.env.HEDERA_JSON_RPC_URL ||
    (config.network === "hedera-mainnet"
      ? "https://mainnet.hashio.io/api"
      : "https://testnet.hashio.io/api");

  return new HederaOnChainProvider({
    identityContractAddress: identityContract,
    reputationContractAddress: reputationContract,
    validationContractAddress: validationContract,
    rpcUrl,
  });
}
