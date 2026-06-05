import { NextResponse } from 'next/server';
import { AddressSchema } from '@/lib/types';
import { prewarm } from '@/lib/strategy/prewarm';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';
export const maxDuration = 120; // prewarm blocks on up to 5 LLM calls (~60-90s)

export async function POST(req: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON body' }, { status: 400 });
  }
  const wallet = (body as { wallet?: unknown }).wallet;
  const parsed = AddressSchema.safeParse(wallet);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'invalid wallet address' }, { status: 400 });
  }
  const address = parsed.data.toLowerCase() as `0x${string}`;
  try {
    const data = await prewarm(address);
    return NextResponse.json({ ok: true, data });
  } catch (err) {
    logger.error('api/strategies/prewarm', String(err));
    return NextResponse.json({ ok: false, error: 'prewarm failed' }, { status: 500 });
  }
}
