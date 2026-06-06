'use client';

import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import { ApiResponseSchema, type Strategy } from '@/lib/types';

// Client-side mirror of lib/chain/simulate.ts SimulationResult. Defined here as
// a zod schema (not imported) so the server-only simulate module — which pulls
// in the Tenderly admin client — never reaches the browser bundle.
const SimulatedTxSchema = z.object({
  label: z.string(),
  action: z.string(),
  to: z.string(),
  data: z.string(),
  value: z.string(),
  gasUsed: z.string().optional(),
});
export const SimulationResultSchema = z.object({
  ok: z.boolean(),
  mode: z.enum(['simulated', 'estimated']),
  txs: z.array(SimulatedTxSchema),
  totalGasUnits: z.number(),
  totalGasUsd: z.number(),
  gasPriceGwei: z.number(),
  assetChanges: z.array(
    z.object({
      symbol: z.string(),
      amount: z.string(),
      dollarValue: z.string().optional(),
      direction: z.enum(['in', 'out']),
    })
  ),
  error: z.string().optional(),
  failedStep: z.number().optional(),
});
export type SimulationResultDTO = z.infer<typeof SimulationResultSchema>;

export function useSimulateStrategy() {
  return useMutation({
    mutationFn: async (args: { wallet: string; strategy: Strategy }): Promise<SimulationResultDTO> => {
      const res = await fetch('/api/execution/simulate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(args),
      });
      const parsed = ApiResponseSchema(SimulationResultSchema).safeParse(await res.json());
      if (!parsed.success) throw new Error('invalid simulate response shape');
      if (!parsed.data.ok) throw new Error(parsed.data.error);
      return parsed.data.data;
    },
  });
}
