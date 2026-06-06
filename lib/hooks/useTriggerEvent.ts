'use client';

import { useMutation } from '@tanstack/react-query';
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

/**
 * Trigger a risk event: POST /api/events/[event_id]/trigger → cached
 * StrategyMatrixEntry (no LLM, D-007). A 404 ("please prewarm first") surfaces
 * as the thrown error message for the UI to show.
 */
export function useTriggerEvent() {
  return useMutation({
    mutationFn: async ({ wallet, eventId }: TriggerArgs): Promise<StrategyMatrixEntry> => {
      const res = await fetch(`/api/events/${eventId}/trigger`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ wallet }),
      });
      const parsed = ApiResponseSchema(StrategyMatrixEntrySchema).safeParse(await res.json());
      if (!parsed.success) throw new Error('invalid trigger response shape');
      if (!parsed.data.ok) throw new Error(parsed.data.error);
      return parsed.data.data;
    },
  });
}
