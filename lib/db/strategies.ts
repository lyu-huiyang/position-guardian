/**
 * strategy_cache read/write. Mirrors lib/db/positions.ts, but entries are
 * PERSISTENT (no TTL): they are baked before the demo and must survive it
 * (D-007). The signal layer reads them in <50ms on event trigger.
 */
import { getDb, nowSec } from './index';
import { logger } from '@/lib/logger';
import {
  parseOrThrow,
  StrategyMatrixEntrySchema,
  type StrategyMatrixEntry,
  type RiskEventId,
} from '@/lib/types';

/** LLM call metadata captured at prewarm time (transparency panel, T3.5). */
export interface StrategyMeta {
  model: string;
  attempts: number;
  ms: number;
  usage: { input: number; output: number };
}

export interface CachedStrategy {
  entry: StrategyMatrixEntry;
  meta: StrategyMeta | null;
  generatedAt: number;
}

function parseMeta(raw: string | null): StrategyMeta | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as StrategyMeta;
  } catch {
    return null;
  }
}

type Row = { matrix_entry_json: string; meta_json: string | null; generated_at: number };

// Returns null on a corrupt/stale row (bad JSON or schema drift between prewarm
// and demo) so callers treat it as a cache-miss → the trigger route answers a
// clean 404 "please prewarm first" instead of a 500 (strategy_cache is the
// demo's single source of truth, D-014).
function rowToCached(row: Row): CachedStrategy | null {
  let entry: StrategyMatrixEntry;
  try {
    entry = parseOrThrow(StrategyMatrixEntrySchema, JSON.parse(row.matrix_entry_json), 'strategy_cache');
  } catch (err) {
    logger.warn('strategy_cache', `corrupt entry treated as cache-miss: ${String(err)}`);
    return null;
  }
  return { entry, meta: parseMeta(row.meta_json), generatedAt: row.generated_at };
}

export function getCachedStrategy(wallet: string, eventId: RiskEventId): CachedStrategy | null {
  const row = getDb()
    .prepare(
      'SELECT matrix_entry_json, meta_json, generated_at FROM strategy_cache WHERE wallet = ? AND event_id = ?'
    )
    .get(wallet.toLowerCase(), eventId) as Row | undefined;
  return row ? rowToCached(row) : null;
}

export function setCachedStrategy(
  wallet: string,
  eventId: RiskEventId,
  entry: StrategyMatrixEntry,
  meta?: StrategyMeta
): void {
  getDb()
    .prepare(
      'INSERT OR REPLACE INTO strategy_cache (wallet, event_id, matrix_entry_json, generated_at, meta_json) VALUES (?, ?, ?, ?, ?)'
    )
    .run(
      wallet.toLowerCase(),
      eventId,
      JSON.stringify(entry),
      nowSec(),
      meta ? JSON.stringify(meta) : null
    );
}

/** All cached entries for a wallet (signal layer / UI listing). */
export function getCachedStrategies(wallet: string): CachedStrategy[] {
  const rows = getDb()
    .prepare(
      'SELECT matrix_entry_json, meta_json, generated_at FROM strategy_cache WHERE wallet = ? ORDER BY event_id'
    )
    .all(wallet.toLowerCase()) as Row[];
  return rows.map(rowToCached).filter((c): c is CachedStrategy => c !== null);
}

export function countCachedStrategies(wallet: string): number {
  const row = getDb()
    .prepare('SELECT COUNT(*) AS n FROM strategy_cache WHERE wallet = ?')
    .get(wallet.toLowerCase()) as { n: number };
  return row.n;
}
