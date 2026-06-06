import { NextResponse } from 'next/server';
import { AddressSchema, RiskEventIdSchema } from '@/lib/types';
import { getCachedStrategy } from '@/lib/db/strategies';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';

/**
 * Simulate a risk-event trigger (demo mock): look up the wallet's pre-generated
 * StrategyMatrixEntry in strategy_cache and return it immediately. Pure SQLite,
 * <50ms, never calls the LLM (D-007).
 */
export async function POST(
  req: Request,
  ctx: { params: Promise<{ event_id: string }> }
): Promise<NextResponse> {
  const { event_id } = await ctx.params;
  const evt = RiskEventIdSchema.safeParse(event_id);
  if (!evt.success) {
    // Well-formed path naming a non-existent event → 404 (consistent with the
    // un-prewarmed 404 below), not 400.
    return NextResponse.json({ ok: false, error: 'unknown event_id' }, { status: 404 });
  }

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
  // `params` is accepted but ignored: the cache is keyed by (wallet, event_id);
  // real trigger params are a production concern, out of demo scope.

  try {
    const cached = getCachedStrategy(addr.data.toLowerCase(), evt.data);
    if (!cached) {
      return NextResponse.json({ ok: false, error: 'please prewarm first' }, { status: 404 });
    }
    return NextResponse.json({
      ok: true,
      data: { entry: cached.entry, meta: cached.meta, generated_at: cached.generatedAt },
    });
  } catch (err) {
    logger.error('api/events/trigger', String(err));
    return NextResponse.json({ ok: false, error: 'failed to read strategy cache' }, { status: 500 });
  }
}
