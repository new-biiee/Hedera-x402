/**
 * ERC-8004 Reputation Registry
 * Manages agent reputation with on-chain attestations
 */

import { eq, desc } from 'drizzle-orm';
import type { HederaSigner } from '@/lib/erc8004/chain/types';
import { db } from '@/lib/db';
import { agentReputations, reputationFeedback, agents } from '@/lib/db/schema';
import type {
  FeedbackSubmission,
  FeedbackRecord,
  AgentReputationScore,
  ERC8004Config,
} from '../types';
import { resolveERC8004Config } from '../types';
import { calculateTrustLevel, calculateSuccessRate, calculateAverage } from './scoring';

/**
 * Generate unique ID for feedback records
 */
function generateFeedbackId(): string {
  return `feedback_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Generate unique ID for reputation records
 */
function generateReputationId(agentId: string): string {
  return `rep_${agentId}`;
}

/**
 * ERC-8004 Reputation Registry
 * Manages agent reputation scores and feedback with optional on-chain attestations
 */
export class ReputationRegistry {
  private network: string;
  private config: ERC8004Config;

  constructor(config?: Partial<ERC8004Config>) {
    this.config = resolveERC8004Config(config);
    this.network = this.config.network || 'hedera-testnet';
  }

  /**
   * Submit feedback for an agent
   */
  async submitFeedback(
    feedback: FeedbackSubmission,
    signer?: HederaSigner
  ): Promise<{ feedbackId: string; attestationHash?: string }> {
    // Validate feedback
    this.validateFeedback(feedback);

    // Check if agent exists
    const agentResult = await db
      .select()
      .from(agents)
      .where(eq(agents.id, feedback.agentId))
      .limit(1);

    if (agentResult.length === 0) {
      throw new Error(`Agent not found: ${feedback.agentId}`);
    }

    // Create feedback record
    const feedbackId = generateFeedbackId();
    const now = new Date();

    await db.insert(reputationFeedback).values({
      id: feedbackId,
      agentId: feedback.agentId,
      clientAddress: feedback.clientAddress,
      jobId: feedback.jobId,
      overallScore: feedback.overallScore,
      reliabilityScore: feedback.reliabilityScore,
      speedScore: feedback.speedScore,
      accuracyScore: feedback.accuracyScore,
      tags: feedback.tags || [],
      comment: feedback.comment,
      paymentHash: feedback.paymentHash,
      paymentAmount: feedback.paymentAmount,
      createdAt: now,
    });

    // Update aggregated reputation
    await this.updateAggregatedReputation(feedback.agentId);

    // Submit to HCS in the background — truly fire-and-forget so the API returns fast.
    // The attestationHash is written back to the DB once the tx confirms.
    const hcsTopicId = process.env.HCS_REPUTATION_TOPIC_ID;
    const network = this.network;
    if (hcsTopicId) {
      const payload = {
        agentId: feedback.agentId,
        clientAddress: feedback.clientAddress,
        score: feedback.overallScore,
        paymentHash: feedback.paymentHash,
        paymentAmount: feedback.paymentAmount,
        timestamp: Date.now(),
      };
      import('@/lib/hedera-utils')
        .then(({ submitReputationMessage }) =>
          submitReputationMessage(hcsTopicId, payload, network)
        )
        .then((hcsTxId) => {
          if (hcsTxId) {
            db.update(reputationFeedback)
              .set({ attestationHash: hcsTxId })
              .where(eq(reputationFeedback.id, feedbackId))
              .catch((e: unknown) =>
                console.warn('[ReputationRegistry] Failed to persist HCS txId:', e)
              );
          }
        })
        .catch((hcsErr: unknown) =>
          console.warn('[ReputationRegistry] HCS submit failed (non-fatal):', hcsErr)
        );
    }

    // Create on-chain EVM attestation if signer provided and on-chain is enabled
    let attestationHash: string | undefined;
    if (signer && this.config.onChainEnabled) {
      const evmAttestation = await this.createOnChainAttestation(
        feedback.agentId,
        feedback.clientAddress,
        feedback.overallScore,
        feedback.paymentHash,
        signer
      );
      if (evmAttestation) attestationHash = evmAttestation;
    }

    return { feedbackId, attestationHash };
  }

  /**
   * Get agent reputation score
   */
  async getReputation(agentId: string): Promise<AgentReputationScore | null> {
    const result = await db
      .select()
      .from(agentReputations)
      .where(eq(agentReputations.agentId, agentId))
      .limit(1);

    if (result.length === 0) {
      return null;
    }

    const rep = result[0];
    const successRate = calculateSuccessRate(
      rep.totalTransactions || 0,
      rep.successfulTransactions || 0
    );

    return {
      agentId: rep.agentId,
      trustLevel: rep.trustLevel || 0,
      averageScore: rep.averageScore || 0,
      totalFeedback: rep.totalFeedbackCount || 0,
      scores: {
        reliability: rep.reliabilityScore || 0,
        speed: rep.speedScore || 0,
        accuracy: rep.accuracyScore || 0,
      },
      transactions: {
        total: rep.totalTransactions || 0,
        successful: rep.successfulTransactions || 0,
        successRate,
      },
      latestAttestationHash: rep.latestAttestationHash || undefined,
      updatedAt: rep.updatedAt,
    };
  }

  /**
   * Get feedback history for an agent
   */
  async getFeedbackHistory(
    agentId: string,
    options?: { limit?: number; offset?: number }
  ): Promise<FeedbackRecord[]> {
    const results = await db
      .select()
      .from(reputationFeedback)
      .where(eq(reputationFeedback.agentId, agentId))
      .orderBy(desc(reputationFeedback.createdAt))
      .limit(options?.limit || 50)
      .offset(options?.offset || 0);

    return results.map(record => ({
      id: record.id,
      agentId: record.agentId,
      clientAddress: record.clientAddress,
      jobId: record.jobId || undefined,
      overallScore: record.overallScore,
      reliabilityScore: record.reliabilityScore || undefined,
      speedScore: record.speedScore || undefined,
      accuracyScore: record.accuracyScore || undefined,
      tags: (record.tags as string[]) || [],
      comment: record.comment || undefined,
      paymentHash: record.paymentHash || undefined,
      paymentAmount: record.paymentAmount || undefined,
      attestationHash: record.attestationHash || undefined,
      createdAt: record.createdAt,
    }));
  }

  /**
   * Record a successful transaction (increments success count)
   */
  async recordTransaction(
    agentId: string,
    successful: boolean,
    paymentHash?: string
  ): Promise<void> {
    // Ensure reputation record exists
    await this.ensureReputationRecord(agentId);

    const result = await db
      .select()
      .from(agentReputations)
      .where(eq(agentReputations.agentId, agentId))
      .limit(1);

    if (result.length === 0) return;

    const current = result[0];
    const newTotal = (current.totalTransactions || 0) + 1;
    const newSuccessful = successful
      ? (current.successfulTransactions || 0) + 1
      : (current.successfulTransactions || 0);

    // Recalculate trust level
    const newTrustLevel = calculateTrustLevel({
      averageScore: current.averageScore || 0,
      feedbackCount: current.totalFeedbackCount || 0,
      successRate: newTotal > 0 ? newSuccessful / newTotal : 0,
      reliabilityScore: current.reliabilityScore || 0,
      speedScore: current.speedScore || 0,
      accuracyScore: current.accuracyScore || 0,
    });

    await db
      .update(agentReputations)
      .set({
        totalTransactions: newTotal,
        successfulTransactions: newSuccessful,
        trustLevel: newTrustLevel,
        updatedAt: new Date(),
      })
      .where(eq(agentReputations.agentId, agentId));
  }

  /**
   * Update aggregated reputation from all feedback
   */
  private async updateAggregatedReputation(agentId: string): Promise<void> {
    // Get all feedback for agent
    const feedback = await db
      .select()
      .from(reputationFeedback)
      .where(eq(reputationFeedback.agentId, agentId));

    const count = feedback.length;
    if (count === 0) return;

    // Calculate averages
    const overallScores = feedback.map(f => f.overallScore);
    const reliabilityScores = feedback
      .filter(f => f.reliabilityScore != null)
      .map(f => f.reliabilityScore!);
    const speedScores = feedback
      .filter(f => f.speedScore != null)
      .map(f => f.speedScore!);
    const accuracyScores = feedback
      .filter(f => f.accuracyScore != null)
      .map(f => f.accuracyScore!);

    const avgScore = calculateAverage(overallScores);
    const avgReliability = reliabilityScores.length > 0
      ? calculateAverage(reliabilityScores)
      : 0;
    const avgSpeed = speedScores.length > 0
      ? calculateAverage(speedScores)
      : 0;
    const avgAccuracy = accuracyScores.length > 0
      ? calculateAverage(accuracyScores)
      : 0;

    // Get existing reputation for transaction data
    const existing = await db
      .select()
      .from(agentReputations)
      .where(eq(agentReputations.agentId, agentId))
      .limit(1);

    const totalTransactions = existing.length > 0
      ? (existing[0].totalTransactions || 0)
      : 0;
    const successfulTransactions = existing.length > 0
      ? (existing[0].successfulTransactions || 0)
      : 0;

    // Calculate trust level
    const trustLevel = calculateTrustLevel({
      averageScore: avgScore,
      feedbackCount: count,
      successRate: totalTransactions > 0
        ? successfulTransactions / totalTransactions
        : 1, // Default to 100% if no transactions yet
      reliabilityScore: avgReliability,
      speedScore: avgSpeed,
      accuracyScore: avgAccuracy,
    });

    // Upsert reputation record
    const repId = generateReputationId(agentId);
    const now = new Date();

    if (existing.length === 0) {
      await db.insert(agentReputations).values({
        id: repId,
        agentId,
        totalScore: Math.round(avgScore * count),
        totalFeedbackCount: count,
        averageScore: avgScore,
        reliabilityScore: avgReliability,
        speedScore: avgSpeed,
        accuracyScore: avgAccuracy,
        trustLevel,
        totalTransactions: 0,
        successfulTransactions: 0,
        updatedAt: now,
      });
    } else {
      await db
        .update(agentReputations)
        .set({
          totalScore: Math.round(avgScore * count),
          totalFeedbackCount: count,
          averageScore: avgScore,
          reliabilityScore: avgReliability,
          speedScore: avgSpeed,
          accuracyScore: avgAccuracy,
          trustLevel,
          updatedAt: now,
        })
        .where(eq(agentReputations.agentId, agentId));
    }
  }

  /**
   * Ensure a reputation record exists for an agent
   */
  private async ensureReputationRecord(agentId: string): Promise<void> {
    const existing = await db
      .select()
      .from(agentReputations)
      .where(eq(agentReputations.agentId, agentId))
      .limit(1);

    if (existing.length === 0) {
      await db.insert(agentReputations).values({
        id: generateReputationId(agentId),
        agentId,
        totalScore: 0,
        totalFeedbackCount: 0,
        averageScore: 0,
        reliabilityScore: 0,
        speedScore: 0,
        accuracyScore: 0,
        trustLevel: 0,
        totalTransactions: 0,
        successfulTransactions: 0,
        updatedAt: new Date(),
      });
    }
  }

  /**
   * Create on-chain attestation for feedback
   */
  private async createOnChainAttestation(
    agentId: string,
    clientAddress: string,
    score: number,
    paymentHash: string | undefined,
    signer: HederaSigner
  ): Promise<string> {
    const { createOnChainProvider } = await import('@/lib/erc8004/chain/types');
    const provider = createOnChainProvider({ enabled: true, network: this.network });

    const result = await provider.attestFeedback(
      agentId,
      clientAddress,
      score,
      paymentHash,
      signer
    );

    if (result.attestationHash) {
      await db
        .update(agentReputations)
        .set({
          latestAttestationHash: result.attestationHash,
          updatedAt: new Date(),
        })
        .where(eq(agentReputations.agentId, agentId));
    }

    return result.attestationHash;
  }

  /**
   * Validate feedback submission
   */
  private validateFeedback(feedback: FeedbackSubmission): void {
    if (!feedback.agentId) {
      throw new Error('Agent ID is required');
    }
    if (!feedback.clientAddress) {
      throw new Error('Client address is required');
    }
    if (feedback.overallScore < 1 || feedback.overallScore > 5) {
      throw new Error('Overall score must be between 1 and 5');
    }
    if (feedback.reliabilityScore !== undefined &&
        (feedback.reliabilityScore < 1 || feedback.reliabilityScore > 5)) {
      throw new Error('Reliability score must be between 1 and 5');
    }
    if (feedback.speedScore !== undefined &&
        (feedback.speedScore < 1 || feedback.speedScore > 5)) {
      throw new Error('Speed score must be between 1 and 5');
    }
    if (feedback.accuracyScore !== undefined &&
        (feedback.accuracyScore < 1 || feedback.accuracyScore > 5)) {
      throw new Error('Accuracy score must be between 1 and 5');
    }
  }

  /**
   * Delete all reputation data for an agent
   */
  async deleteReputation(agentId: string): Promise<boolean> {
    // Delete feedback
    await db
      .delete(reputationFeedback)
      .where(eq(reputationFeedback.agentId, agentId));

    // Delete reputation
    const result = await db
      .delete(agentReputations)
      .where(eq(agentReputations.agentId, agentId))
      .returning();

    return result.length > 0;
  }
}

