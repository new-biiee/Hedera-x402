/**
 * GET /api/erc8004/reputation/audit?agentId=xxx
 *
 * Public endpoint that reads raw HCS topic messages from the Hedera mirror node
 * and computes an agent's reputation score independently of the database.
 *
 * This proves the audit trail is verifiable by anyone: given the same TopicId,
 * any party can replay all messages and arrive at the same trust score.
 */

import { NextRequest, NextResponse } from "next/server";
import { queryTopicMessages } from "@/lib/hedera-utils";
import { aggregateHCSReputation, scoresMatch } from "@/lib/erc8004/reputation/hcs";
import { ReputationRegistry } from "@/lib/erc8004/reputation/registry";
import { getTrustLevelLabel, getTrustLevelColor } from "@/lib/erc8004/reputation/scoring";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const agentId = searchParams.get("agentId");
  const network = process.env.HEDERA_NETWORK || "hedera-testnet";

  const topicId = process.env.HCS_REPUTATION_TOPIC_ID;
  if (!topicId) {
    return NextResponse.json(
      {
        success: false,
        error: "HCS reputation audit is not configured. Set HCS_REPUTATION_TOPIC_ID.",
      },
      { status: 501 }
    );
  }

  try {
    // Fetch all messages from HCS (paginated internally)
    const messages = await queryTopicMessages(topicId, agentId ?? undefined, network);

    // Aggregate scores purely from HCS data
    const hcsReputation = aggregateHCSReputation(messages, agentId ?? undefined);

    // Optionally cross-reference with DB score for integrity check
    let dbReputation = null;
    let scoresConsistent = null;

    if (agentId) {
      try {
        const registry = new ReputationRegistry();
        dbReputation = await registry.getReputation(agentId);

        if (dbReputation) {
          scoresConsistent = scoresMatch(
            hcsReputation.averageScore,
            dbReputation.averageScore,
            10 // 10% tolerance
          );
        }
      } catch {
        // DB cross-check is non-essential — don't fail the audit response
      }
    }

    return NextResponse.json({
      success: true,
      topicId,
      network,
      agentId: agentId ?? null,
      hcsAudit: {
        ...hcsReputation,
        trustLevelLabel: getTrustLevelLabel(hcsReputation.trustLevel),
        trustLevelColor: getTrustLevelColor(hcsReputation.trustLevel),
        messageCount: messages.length,
        verificationNote:
          "This score is computed entirely from HCS messages. " +
          `Replay by querying topic ${topicId} on the Hedera mirror node.`,
      },
      integrity: agentId
        ? {
            dbScore: dbReputation?.averageScore ?? null,
            hcsScore: hcsReputation.averageScore,
            consistent: scoresConsistent,
          }
        : undefined,
      messages: messages.map((m) => ({
        agentId: m.agentId,
        score: m.score,
        clientAddress: m.clientAddress,
        paymentVerified: !!m.paymentHash,
        timestamp: m.timestamp,
      })),
    });
  } catch (error: any) {
    console.error("[HCS Audit] Error:", error);
    return NextResponse.json(
      { success: false, error: error.message ?? String(error) },
      { status: 500 }
    );
  }
}
