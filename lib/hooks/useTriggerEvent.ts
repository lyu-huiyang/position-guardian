'use client';

import { useMutation } from '@tanstack/react-query';
import { z } from 'zod';
import {
  ApiResponseSchema,
  StrategyMatrixEntrySchema,
  type StrategyMatrixEntry,
  type RiskEventId,
} from '@/lib/types';

export interface TriggerArgs {
  wallet: string;
  eventId: RiskEventId;
}

/** LLM call metadata (client mirror of lib/db StrategyMeta). */
export const StrategyMetaSchema = z.object({
  model: z.string(),
  attempts: z.number(),
  ms: z.number(),
  usage: z.object({ input: z.number(), output: z.number() }),
});
export type StrategyMeta = z.infer<typeof StrategyMetaSchema>;

const TriggerDataSchema = z.object({
  entry: StrategyMatrixEntrySchema,
  meta: StrategyMetaSchema.nullable(),
  generated_at: z.number(),
});

export interface TriggerResult {
  entry: StrategyMatrixEntry;
  meta: StrategyMeta | null;
  generatedAt: number;
}

/**
 * Trigger a risk event: POST /api/events/[event_id]/trigger → cached
 * StrategyMatrixEntry + LLM metadata (no LLM call, D-007). A 404
 * ("please prewarm first") surfaces as the thrown error message.
 */
export function useTriggerEvent() {
  return useMutation({
    mutationFn: async ({ wallet, eventId }: TriggerArgs): Promise<TriggerResult> => {
      const res = await fetch(`/api/events/${eventId}/trigger`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ wallet }),
      });
      const parsed = ApiResponseSchema(TriggerDataSchema).safeParse(await res.json());
      if (!parsed.success) throw new Error('invalid trigger response shape');
      if (!parsed.data.ok) throw new Error(parsed.data.error);
      const { entry, meta, generated_at } = parsed.data.data;
      return { entry, meta, generatedAt: generated_at };
    },
  });
}
