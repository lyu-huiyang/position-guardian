import { NextResponse } from 'next/server';
import { AddressSchema, RiskEventIdSchema } from '@/lib/types';
import { getCachedStrategy } from '@/lib/db/strategies';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ wallet: string; event_id: string }> }
): Promise<NextResponse> {
  const { wallet, event_id } = await ctx.params;

  const addr = AddressSchema.safeParse(wallet);
  if (!addr.success) {
    return NextResponse.json({ ok: false, error: 'invalid wallet address' }, { status: 400 });
  }
  const evt = RiskEventIdSchema.safeParse(event_id);
  if (!evt.success) {
    return NextResponse.json({ ok: false, error: 'unknown event_id' }, { status: 404 });
  }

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
    logger.error('api/strategies/[wallet]/[event_id]', String(err));
    return NextResponse.json({ ok: false, error: 'failed to read strategy cache' }, { status: 500 });
  }
}
