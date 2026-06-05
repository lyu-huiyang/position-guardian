/**
 * Sequentially sign and send a strategy's TransactionRequest[] on-chain.
 *
 * Shared execution core for the command-line validator (viem walletClient,
 * private-key signing on the Tenderly vnet) and conceptually mirrored by the
 * frontend hook (wagmi, real MetaMask signing — Day 3). Sends one tx at a time,
 * waits 1 confirmation, and STOPS at the first revert/throw recording where it
 * failed. The app never signs on the user's behalf — this core just sequences
 * txs the user (or the test key) authorizes.
 */
import type { Account, Chain, Hex, Transport, WalletClient } from 'viem';
import { publicClient } from '@/lib/chain/clients';
import { logger } from '@/lib/logger';
import type { TransactionRequest } from '@/lib/chain/actions/types';

export type ExecutionStatus = 'success' | 'failed';

export interface ExecutionProgress {
  index: number; // 0-based
  total: number;
  label: string;
  hash?: Hex;
  status: 'sending' | 'confirmed' | 'failed';
}

export interface ExecutionRun {
  status: ExecutionStatus;
  txHashes: Hex[];
  failedStep?: number; // 0-based index of the tx that failed
  error?: string;
}

export interface ExecutePlanOptions {
  onProgress?: (p: ExecutionProgress) => void;
}

export async function executePlan(
  txs: TransactionRequest[],
  walletClient: WalletClient<Transport, Chain, Account>,
  opts: ExecutePlanOptions = {}
): Promise<ExecutionRun> {
  const { onProgress } = opts;
  const txHashes: Hex[] = [];

  for (let i = 0; i < txs.length; i++) {
    const tx = txs[i];
    onProgress?.({ index: i, total: txs.length, label: tx.label, status: 'sending' });
    try {
      const hash = await walletClient.sendTransaction({
        to: tx.to,
        data: tx.data,
        value: tx.value,
      });
      const receipt = await publicClient.waitForTransactionReceipt({ hash });
      txHashes.push(hash);
      if (receipt.status === 'reverted') {
        onProgress?.({ index: i, total: txs.length, label: tx.label, hash, status: 'failed' });
        logger.error('executePlan', `step ${i + 1} (${tx.label}) reverted: ${hash}`);
        return { status: 'failed', txHashes, failedStep: i, error: `step ${i + 1} reverted` };
      }
      onProgress?.({ index: i, total: txs.length, label: tx.label, hash, status: 'confirmed' });
      logger.info('executePlan', `step ${i + 1}/${txs.length} ${tx.label} ✓ ${hash}`);
    } catch (err) {
      onProgress?.({ index: i, total: txs.length, label: tx.label, status: 'failed' });
      logger.error('executePlan', `step ${i + 1} (${tx.label}) failed: ${String(err)}`);
      return { status: 'failed', txHashes, failedStep: i, error: String(err) };
    }
  }

  return { status: 'success', txHashes };
}
