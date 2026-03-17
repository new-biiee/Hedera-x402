import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getAgentById } from '@/lib/storage/agents';
import { IdentityRegistry } from '@/lib/erc8004/identity/registry';
import type { HederaSigner } from '@/lib/erc8004/chain/types';
import { getAgentWalletPrivateKey, getAgentWallet } from '@/lib/storage/agent-wallets';

/**
 * Verify agent identity (marks verified in DB and optionally on-chain via ERC-8004 contracts)
 * On-chain verification requires ERC8004_ADMIN_PRIVATE_KEY and ERC8004_ADMIN_ACCOUNT_ID to be set.
 */
export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { agentId } = await request.json();
    if (!agentId) {
      return NextResponse.json({ error: 'agentId is required' }, { status: 400 });
    }

    const agent = await getAgentById(agentId, session.user.id);
    if (!agent) {
      return NextResponse.json({ error: 'Agent not found' }, { status: 404 });
    }

    const registry = new IdentityRegistry();

    // Build the agent wallet signer (for minting)
    let agentWalletSigner: HederaSigner | undefined;
    try {
      const agentWallet = await getAgentWallet(agentId);
      const agentWalletPrivateKey = await getAgentWalletPrivateKey(agentId);
      if (agentWallet) {
        agentWalletSigner = {
          accountId: agentWallet.walletAddress,
          privateKey: agentWalletPrivateKey,
        };
        console.log(`[verify] Agent wallet signer: ${agentWalletSigner.accountId}`);
      }
    } catch (error) {
      console.warn('[verify] Failed to get agent wallet for minting:', error);
    }

    // Build the admin signer (for on-chain verification)
    let adminSigner: HederaSigner | undefined;
    const adminPrivateKey = process.env.HEDERA_ADMIN_PRIVATE_KEY;
    const adminAccountId =
      process.env.HEDERA_ADMIN_ACCOUNT_ID || process.env.HEDERA_OPERATOR_ID;

    if (adminPrivateKey && adminAccountId) {
      adminSigner = { accountId: adminAccountId, privateKey: adminPrivateKey };
      console.log(`[verify] Admin signer: ${adminSigner.accountId}`);
    } else {
      console.warn('[verify] HEDERA_ADMIN_PRIVATE_KEY or HEDERA_ADMIN_ACCOUNT_ID not set — on-chain verification disabled');
    }

    const result = await registry.verifyIdentity(agentId, session.user.id, adminSigner, agentWalletSigner);

    let message = 'Identity verified';
    if (result.mintTxHash && result.verifyTxHash) {
      message = `Identity minted and verified on-chain. Mint: ${result.mintTxHash}, Verify: ${result.verifyTxHash}`;
    } else if (result.mintTxHash) {
      message = `Identity minted on-chain. Transaction: ${result.mintTxHash}`;
    } else if (result.verifyTxHash) {
      message = `Identity verified on-chain. Transaction: ${result.verifyTxHash}`;
    } else if (result.identity.tokenAddress) {
      message = 'Identity verified in database (on-chain verification failed or not configured)';
    } else {
      message = 'Identity verified in database (not minted on-chain yet)';
    }

    return NextResponse.json({
      success: true,
      identity: result.identity,
      onChainVerified: !!(result.mintTxHash || result.verifyTxHash),
      mintTxHash: result.mintTxHash,
      verifyTxHash: result.verifyTxHash,
      message,
    });
  } catch (error: any) {
    console.error('[verify] Error verifying identity:', error);

    let errorMessage = error.message || 'Failed to verify identity';
    if (errorMessage.includes('Insufficient balance') || errorMessage.includes('INSUFFICIENT_BALANCE')) {
      errorMessage +=
        '\n\nTo fix this:\n1. Go to Agent Settings\n2. Click "Fund Agent" button\n3. Fund the agent wallet with HBAR\n4. Try verifying again';
    }

    return NextResponse.json({ error: errorMessage }, { status: 500 });
  }
}
