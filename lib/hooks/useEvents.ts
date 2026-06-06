'use client';

import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { ApiResponseSchema, RiskEventDefSchema, type RiskEventDef } from '@/lib/types';

/** Fetch + validate the static risk-event catalog from /api/events. */
export function useEvents() {
  return useQuery({
    queryKey: ['events'],
    queryFn: async (): Promise<RiskEventDef[]> => {
      const res = await fetch('/api/events');
      const parsed = ApiResponseSchema(z.array(RiskEventDefSchema)).safeParse(await res.json());
      if (!parsed.success) throw new Error('invalid /api/events response shape');
      if (!parsed.data.ok) throw new Error(parsed.data.error);
      return parsed.data.data;
    },
    staleTime: Infinity, // static catalog
  });
}
