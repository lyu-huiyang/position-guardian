import { getDb, nowSec } from './index';
import { parseOrThrow, WalletPositionsSchema, type WalletPositions } from '@/lib/types';

const TTL_SECONDS = 5 * 60;

/** Returns cached positions if present and within TTL, else null. */
export function getCachedPositions(wallet: string): WalletPositions | null {
  const row = getDb()
    .prepare('SELECT positions_json, fetched_at FROM positions_cache WHERE wallet = ?')
    .get(wallet.toLowerCase()) as { positions_json: string; fetched_at: number } | undefined;
  if (!row) return null;
  if (nowSec() - row.fetched_at > TTL_SECONDS) return null;
  return parseOrThrow(WalletPositionsSchema, JSON.parse(row.positions_json), 'positions_cache');
}

export function setCachedPositions(wallet: string, positions: WalletPositions): void {
  getDb()
    .prepare(
      'INSERT OR REPLACE INTO positions_cache (wallet, positions_json, fetched_at) VALUES (?, ?, ?)'
    )
    .run(wallet.toLowerCase(), JSON.stringify(positions), nowSec());
}

/**
 * Drop the cached positions for a wallet. Call after an on-chain execution so a
 * follow-up read/simulate resolves percentage params against fresh balances
 * instead of the stale pre-execution snapshot (TTL alone would serve stale data
 * for up to 5 minutes).
 */
export function clearCachedPositions(wallet: string): void {
  getDb().prepare('DELETE FROM positions_cache WHERE wallet = ?').run(wallet.toLowerCase());
}
