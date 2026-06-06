'use client';

/**
 * Frontend execution hook: sequentially sign + send a strategy's
 * TransactionRequest[] via the user's wallet (wagmi/MetaMask), waiting one
 * confirmation per tx and stopping at the first revert. Mirrors the server-side
 * executePlan core. Real signing is exercised in Day 3 (T3.3); this builds the
 * contract the UI binds to.
 */
import { useCallback, useState } from 'react';
import { useSendTransaction, usePublicClient } from 'wagmi';
import type { Hex } from 'viem';
import type { TransactionRequest } from '@/lib/chain/actions/types';

export type ExecStepStatus = 'pending' | 'sending' | 'confirmed' | 'failed';
export interface ExecStepState {
  label: string;
  status: ExecStepStatus;
  hash?: Hex;
}
export interface ExecuteResult {
  status: 'success' | 'failed';
  txHashes: Hex[];
  failedStep?: number;
}

export function useExecuteStrategy() {
  const { sendTransactionAsync } = useSendTransaction();
  const publicClient = usePublicClient();
  const [steps, setSteps] = useState<ExecStepState[]>([]);
  const [current, setCurrent] = useState(-1);
  const [status, setStatus] = useState<'idle' | 'running' | 'success' | 'failed'>('idle');
  const [error, setError] = useState<string | undefined>(undefined);

  const execute = useCallback(
    async (txs: TransactionRequest[]): Promise<ExecuteResult> => {
      if (!publicClient) throw new Error('wallet not connected (no public client)');
      setSteps(txs.map((t) => ({ label: t.label, status: 'pending' as const })));
      setStatus('running');
      setError(undefined);
      const txHashes: Hex[] = [];

      for (let i = 0; i < txs.length; i++) {
        setCurrent(i);
        setSteps((prev) => prev.map((s, idx) => (idx === i ? { ...s, status: 'sending' } : s)));
        try {
          const hash = await sendTransactionAsync({
            to: txs[i].to,
            data: txs[i].data,
            value: txs[i].value,
          });
          const receipt = await publicClient.waitForTransactionReceipt({ hash });
          txHashes.push(hash);
          if (receipt.status === 'reverted') {
            setSteps((prev) => prev.map((s, idx) => (idx === i ? { ...s, status: 'failed', hash } : s)));
            setError(`第 ${i + 1} 步链上回滚（${txs[i].label}）`);
            setStatus('failed');
            return { status: 'failed', txHashes, failedStep: i };
          }
          setSteps((prev) => prev.map((s, idx) => (idx === i ? { ...s, status: 'confirmed', hash } : s)));
        } catch (err) {
          const msg =
            (err as { shortMessage?: string }).shortMessage ?? (err as Error).message ?? String(err);
          setSteps((prev) => prev.map((s, idx) => (idx === i ? { ...s, status: 'failed' } : s)));
          setError(`第 ${i + 1} 步失败：${msg}`);
          setStatus('failed');
          return { status: 'failed', txHashes, failedStep: i };
        }
      }

      setStatus('success');
      return { status: 'success', txHashes };
    },
    [publicClient, sendTransactionAsync]
  );

  const reset = useCallback(() => {
    setSteps([]);
    setCurrent(-1);
    setStatus('idle');
    setError(undefined);
  }, []);

  return { execute, reset, steps, current, status, error, running: status === 'running' };
}
