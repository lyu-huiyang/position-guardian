import { NextResponse } from 'next/server';
import { z } from 'zod';
import { AddressSchema, RiskEventIdSchema, StrategyStepSchema } from '@/lib/types';
import { recordExecution } from '@/lib/db/executions';
import { clearCachedPositions } from '@/lib/db/positions';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';

const BodySchema = z.object({
  wallet: AddressSchema,
  event_id: RiskEventIdSchema,
  strategy_rank: z.number().int().min(1).max(3),
  steps: z.array(StrategyStepSchema),
  tx_hashes: z.array(z.string()),
  status: z.enum(['success', 'failed']),
});

export async function POST(req: Request): Promise<NextResponse> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON body' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'invalid execution record' }, { status: 400 });
  }
  try {
    const b = parsed.data;
    recordExecution({
      wallet: b.wallet,
      eventId: b.event_id,
      rank: b.strategy_rank,
      steps: b.steps,
      txHashes: b.tx_hashes,
      status: b.status,
    });
    // The execution mutated on-chain balances; drop the stale positions cache so
    // the next read/simulate resolves against fresh state (review C3).
    clearCachedPositions(b.wallet);
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error('api/execution/record', String(err));
    return NextResponse.json({ ok: false, error: 'failed to record execution' }, { status: 500 });
  }
}
