import { NextResponse } from 'next/server';
import { AddressSchema, StrategySchema } from '@/lib/types';
import { getCachedPositions, setCachedPositions } from '@/lib/db/positions';
import { fetchFromChain } from '@/lib/positions/fetchFromChain';
import { buildExecution, makeContext } from '@/lib/strategy/buildExecution';
import { simulateStrategyTxs } from '@/lib/chain/simulate';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';
export const maxDuration = 30;

export async function POST(req: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON body' }, { status: 400 });
  }
  const addr = AddressSchema.safeParse((body as { wallet?: unknown }).wallet);
  if (!addr.success) {
    return NextResponse.json({ ok: false, error: 'invalid wallet address' }, { status: 400 });
  }
  const strategy = StrategySchema.safeParse((body as { strategy?: unknown }).strategy);
  if (!strategy.success) {
    return NextResponse.json({ ok: false, error: 'invalid strategy' }, { status: 400 });
  }

  const wallet = addr.data.toLowerCase() as `0x${string}`;
  try {
    const cached = getCachedPositions(wallet);
    const positions = cached ?? (await fetchFromChain(wallet));
    if (!cached) setCachedPositions(wallet, positions);

    const txs = await buildExecution(strategy.data, makeContext(wallet, positions));
    // data.ok may be false (simulation proved a revert) while the HTTP request
    // still succeeds — the client needs error/failedStep to display.
    const data = await simulateStrategyTxs(txs, wallet, strategy.data);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    logger.error('api/execution/simulate', String(err));
    return NextResponse.json({ ok: false, error: 'failed to build/simulate strategy' }, { status: 500 });
  }
}
