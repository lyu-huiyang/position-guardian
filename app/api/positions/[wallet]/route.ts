import { NextResponse } from 'next/server';
import { AddressSchema } from '@/lib/types';
import { fetchFromChain } from '@/lib/positions/fetchFromChain';
import { getCachedPositions, setCachedPositions } from '@/lib/db/positions';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ wallet: string }> }
): Promise<NextResponse> {
  const { wallet } = await ctx.params;
  const parsed = AddressSchema.safeParse(wallet);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'invalid wallet address' }, { status: 400 });
  }
  // Normalize to lowercase so the address, cache key, and stored wallet agree.
  const address = parsed.data.toLowerCase() as `0x${string}`;
  try {
    const cached = getCachedPositions(address);
    if (cached) return NextResponse.json({ ok: true, data: cached });

    const data = await fetchFromChain(address);
    setCachedPositions(address, data);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    logger.error('api/positions', String(err));
    return NextResponse.json({ ok: false, error: 'failed to read positions' }, { status: 500 });
  }
}
