import { getDb } from './index';
import { parseOrThrow, WalletPositionsSchema, type WalletPositions } from '@/lib/types';

const TTL_SECONDS = 5 * 60;

function now(): number {
  return Math.floor(Date.now() / 1000);
}

/** Returns cached positions if present and within TTL, else null. */
export function getCachedPositions(wallet: string): WalletPositions | null {
  const row = getDb()
    .prepare('SELECT positions_json, fetched_at FROM positions_cache WHERE wallet = ?')
    .get(wallet.toLowerCase()) as { positions_json: string; fetched_at: number } | undefined;
  if (!row) return null;
  if (now() - row.fetched_at > TTL_SECONDS) return null;
  return parseOrThrow(WalletPositionsSchema, JSON.parse(row.positions_json), 'positions_cache');
}

export function setCachedPositions(wallet: string, positions: WalletPositions): void {
  getDb()
    .prepare(
      'INSERT OR REPLACE INTO positions_cache (wallet, positions_json, fetched_at) VALUES (?, ?, ?)'
    )
    .run(wallet.toLowerCase(), JSON.stringify(positions), now());
}
