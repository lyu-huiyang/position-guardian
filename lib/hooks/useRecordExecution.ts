'use client';

import { useMutation } from '@tanstack/react-query';
import type { RiskEventId, StrategyStep } from '@/lib/types';

export interface RecordArgs {
  wallet: string;
  event_id: RiskEventId;
  strategy_rank: number;
  steps: StrategyStep[];
  tx_hashes: string[];
  status: 'success' | 'failed';
}

/** Persist a completed execution to history. Best-effort — failures don't block UI. */
export function useRecordExecution() {
  return useMutation({
    mutationFn: async (args: RecordArgs): Promise<void> => {
      await fetch('/api/execution/record', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(args),
      });
    },
  });
}
