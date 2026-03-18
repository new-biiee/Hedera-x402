/**
 * HCS Reputation Aggregation
 *
 * Aggregates ERC-8004 reputation scores exclusively from HCS topic messages,
 * providing a fully decentralised, database-independent computation of an
 * agent's trust score. Anyone can replay these messages from the Hedera network
 * and arrive at the same result.
 */

import type { HCSReputationPayload } from "@/lib/hedera-utils";
import { calculateTrustLevel, calculateAverage } from "./scoring";

export interface HCSAggregatedReputation {
  agentId: string;
  totalFeedback: number;
  averageScore: number;
  trustLevel: number;
  minScore: number;
  maxScore: number;
  firstFeedbackAt: number | null;
  lastFeedbackAt: number | null;
  paymentVerifiedCount: number;
}

/**
 * Compute an agent's reputation purely from HCS messages.
 * This is intentionally stateless — no DB reads.
 */
export function aggregateHCSReputation(
  messages: HCSReputationPayload[],
  agentId?: string
): HCSAggregatedReputation {
  const filtered = agentId
    ? messages.filter((m) => m.agentId === agentId)
    : messages;

  if (filtered.length === 0) {
    return {
      agentId: agentId ?? "unknown",
      totalFeedback: 0,
      averageScore: 0,
      trustLevel: 0,
      minScore: 0,
      maxScore: 0,
      firstFeedbackAt: null,
      lastFeedbackAt: null,
      paymentVerifiedCount: 0,
    };
  }

  const scores = filtered.map((m) => m.score);
  const averageScore = calculateAverage(scores);

  const trustLevel = calculateTrustLevel({
    averageScore,
    feedbackCount: filtered.length,
    successRate: 1,
    reliabilityScore: 0,
    speedScore: 0,
    accuracyScore: 0,
  });

  const timestamps = filtered.map((m) => m.timestamp).sort((a, b) => a - b);

  return {
    agentId: agentId ?? filtered[0].agentId,
    totalFeedback: filtered.length,
    averageScore,
    trustLevel,
    minScore: Math.min(...scores),
    maxScore: Math.max(...scores),
    firstFeedbackAt: timestamps[0] ?? null,
    lastFeedbackAt: timestamps[timestamps.length - 1] ?? null,
    paymentVerifiedCount: filtered.filter((m) => !!m.paymentHash).length,
  };
}

/**
 * Verify that an HCS-derived score matches a DB-derived score within a tolerance.
 * Useful for integrity checks in the audit endpoint.
 */
export function scoresMatch(
  hcsScore: number,
  dbScore: number,
  tolerancePct: number = 5
): boolean {
  if (dbScore === 0) return hcsScore === 0;
  const diff = Math.abs(hcsScore - dbScore) / dbScore;
  return diff <= tolerancePct / 100;
}
