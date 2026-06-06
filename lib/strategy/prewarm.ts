/**
 * Offline layer · batch prewarm pipeline.
 *
 * Generates the full strategy matrix (all 5 risk events) for one wallet with
 * bounded concurrency, per-event error isolation, and progress callbacks, then
 * persists each entry to strategy_cache. The demo reads exclusively from this
 * cache (D-007) — prewarm is the only path that calls the LLM.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Address } from 'viem';
import { fetchFromChain } from '@/lib/positions/fetchFromChain';
import { getCachedPositions, setCachedPositions } from '@/lib/db/positions';
import { getCachedStrategy, setCachedStrategy } from '@/lib/db/strategies';
import { getAllEvents } from '@/lib/events/catalog';
import { generateMatrix } from './generateMatrix';
import {
  parseOrThrow,
  MarketContextSchema,
  type MarketContext,
  type RiskEventId,
} from '@/lib/types';
import { logger } from '@/lib/logger';

const MAX_CONCURRENCY = 3; // newapi gateway rate-limit guard (CLAUDE.md)

export type PrewarmStatus = 'generated' | 'skipped' | 'failed';

export interface PrewarmEventResult {
  eventId: RiskEventId;
  status: PrewarmStatus;
  attempts?: number;
  ms?: number;
  error?: string;
}

export interface PrewarmProgress {
  done: number;
  total: number;
  eventId: RiskEventId;
  status: PrewarmStatus;
}

export interface PrewarmOptions {
  force?: boolean; // regenerate even if cached
  onProgress?: (p: PrewarmProgress) => void;
}

export interface PrewarmResult {
  wallet: string;
  total: number;
  generated: number;
  skipped: number;
  failed: number;
  ms: number;
  results: PrewarmEventResult[];
}

/** Read + validate the pre-recorded market snapshot (D-007; no live DefiLlama). */
export function loadMarketSnapshot(): MarketContext {
  const raw = JSON.parse(readFileSync(join(process.cwd(), 'data/market-snapshot.json'), 'utf8'));
  return parseOrThrow(MarketContextSchema, raw, 'market-snapshot');
}

/** Run `fn` over `items` with at most `limit` in flight. Preserves order. */
async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

export async function prewarm(wallet: Address, opts: PrewarmOptions = {}): Promise<PrewarmResult> {
  const { force = false, onProgress } = opts;
  const t0 = Date.now();

  // On --force (demo-prep) bypass any cached positions snapshot and read the
  // chain fresh, then refresh the cache. Otherwise a stale empty snapshot — e.g.
  // a page load hitting a just-created empty vnet BEFORE setup — would make every
  // strategy a no-op (severity=low, 0 steps). Non-forced runs keep cache-first.
  const cached = force ? undefined : getCachedPositions(wallet);
  const positions = cached ?? (await fetchFromChain(wallet));
  if (!cached) setCachedPositions(wallet, positions);

  const market = loadMarketSnapshot();
  const events = getAllEvents();
  const total = events.length;
  let done = 0;

  const results = await mapWithConcurrency(events, MAX_CONCURRENCY, async (event) => {
    let result: PrewarmEventResult;
    try {
      if (!force && getCachedStrategy(wallet, event.id)) {
        result = { eventId: event.id, status: 'skipped' };
      } else {
        const r = await generateMatrix(positions, market, event);
        if (r.entry) {
          setCachedStrategy(wallet, event.id, r.entry, {
            model: r.model,
            attempts: r.attempts,
            ms: r.ms,
            usage: r.usage,
          });
          result = { eventId: event.id, status: 'generated', attempts: r.attempts, ms: r.ms };
        } else {
          result = { eventId: event.id, status: 'failed', attempts: r.attempts, ms: r.ms };
        }
      }
    } catch (err) {
      // Error isolation: one event blowing up must not abort the others.
      logger.error('prewarm', `${event.id} threw: ${String(err)}`);
      result = { eventId: event.id, status: 'failed', error: String(err) };
    }
    done += 1;
    onProgress?.({ done, total, eventId: event.id, status: result.status });
    return result;
  });

  const out: PrewarmResult = {
    wallet,
    total,
    generated: results.filter((r) => r.status === 'generated').length,
    skipped: results.filter((r) => r.status === 'skipped').length,
    failed: results.filter((r) => r.status === 'failed').length,
    ms: Date.now() - t0,
    results,
  };
  logger.info(
    'prewarm',
    `${wallet} done: ${out.generated} generated / ${out.skipped} skipped / ${out.failed} failed in ${out.ms}ms`
  );
  return out;
}
