/**
 * Risk-event catalog loader. Reads the static `data/risk-events.json` (sourced
 * from docs/risk-events.md) and validates it against RiskEventDefSchema.
 *
 * Loaded once and memoized. The signal layer (T2.3) builds its events API on
 * top of these accessors.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { parseOrThrow, RiskEventDefSchema, type RiskEventDef, type RiskEventId } from '@/lib/types';

const EXPECTED_COUNT = 5;

let cache: RiskEventDef[] | null = null;

export function getAllEvents(): RiskEventDef[] {
  if (cache) return cache;
  const raw = JSON.parse(readFileSync(join(process.cwd(), 'data/risk-events.json'), 'utf8'));
  const events = parseOrThrow(z.array(RiskEventDefSchema), raw, 'risk-events.json');
  if (events.length !== EXPECTED_COUNT) {
    throw new Error(`risk-events.json: expected ${EXPECTED_COUNT} events, got ${events.length}`);
  }
  cache = events;
  return events;
}

export function getEvent(id: RiskEventId): RiskEventDef | undefined {
  return getAllEvents().find((e) => e.id === id);
}
