/**
 * strategy_cache read/write. Mirrors lib/db/positions.ts, but entries are
 * PERSISTENT (no TTL): they are baked before the demo and must survive it
 * (D-007). The signal layer reads them in <50ms on event trigger.
 */
import { getDb } from './index';
import {
  parseOrThrow,
  StrategyMatrixEntrySchema,
  type StrategyMatrixEntry,
  type RiskEventId,
} from '@/lib/types';

function now(): number {
  return Math.floor(Date.now() / 1000);
}

export interface CachedStrategy {
  entry: StrategyMatrixEntry;
  generatedAt: number;
}

export function getCachedStrategy(wallet: string, eventId: RiskEventId): CachedStrategy | null {
  const row = getDb()
    .prepare(
      'SELECT matrix_entry_json, generated_at FROM strategy_cache WHERE wallet = ? AND event_id = ?'
    )
    .get(wallet.toLowerCase(), eventId) as
    | { matrix_entry_json: string; generated_at: number }
    | undefined;
  if (!row) return null;
  return {
    entry: parseOrThrow(StrategyMatrixEntrySchema, JSON.parse(row.matrix_entry_json), 'strategy_cache'),
    generatedAt: row.generated_at,
  };
}

export function setCachedStrategy(
  wallet: string,
  eventId: RiskEventId,
  entry: StrategyMatrixEntry
): void {
  getDb()
    .prepare(
      'INSERT OR REPLACE INTO strategy_cache (wallet, event_id, matrix_entry_json, generated_at) VALUES (?, ?, ?, ?)'
    )
    .run(wallet.toLowerCase(), eventId, JSON.stringify(entry), now());
}

/** All cached entries for a wallet (signal layer / UI listing). */
export function getCachedStrategies(wallet: string): CachedStrategy[] {
  const rows = getDb()
    .prepare(
      'SELECT matrix_entry_json, generated_at FROM strategy_cache WHERE wallet = ? ORDER BY event_id'
    )
    .all(wallet.toLowerCase()) as { matrix_entry_json: string; generated_at: number }[];
  return rows.map((row) => ({
    entry: parseOrThrow(StrategyMatrixEntrySchema, JSON.parse(row.matrix_entry_json), 'strategy_cache'),
    generatedAt: row.generated_at,
  }));
}

export function countCachedStrategies(wallet: string): number {
  const row = getDb()
    .prepare('SELECT COUNT(*) AS n FROM strategy_cache WHERE wallet = ?')
    .get(wallet.toLowerCase()) as { n: number };
  return row.n;
}
