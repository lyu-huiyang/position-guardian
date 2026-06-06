'use client';

import { useQuery } from '@tanstack/react-query';
import { ApiResponseSchema, WalletPositionsSchema, type WalletPositions } from '@/lib/types';

/**
 * Fetch + validate a wallet's positions from /api/positions/[wallet].
 * Re-fetches automatically when `address` changes (queryKey).
 */
export function usePositions(address: string | undefined) {
  return useQuery({
    queryKey: ['positions', address],
    enabled: Boolean(address),
    queryFn: async (): Promise<WalletPositions> => {
      const res = await fetch(`/api/positions/${address}`);
      const parsed = ApiResponseSchema(WalletPositionsSchema).safeParse(await res.json());
      if (!parsed.success) throw new Error('invalid API response shape');
      if (!parsed.data.ok) throw new Error(parsed.data.error);
      return parsed.data.data;
    },
  });
}
