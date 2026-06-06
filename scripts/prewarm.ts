/**
 * Pre-bake the full strategy matrix for a wallet into strategy_cache (D-007).
 *
 * Run: `pnpm strategy:prewarm`              (uses the demo wallet)
 *      `pnpm strategy:prewarm 0xabc...`     (explicit wallet)
 *      `pnpm strategy:prewarm --force`      (regenerate even if cached)
 */
import './load-local-env'; // must precede the LLM client import
import type { Address } from 'viem';
import { getWalletClient } from '@/lib/chain/clients';
import { prewarm } from '@/lib/strategy/prewarm';
import { logger } from '@/lib/logger';

function pickWallet(): Address {
  const positional = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  // A malformed positional arg must abort rather than silently fall back to the
  // demo wallet — otherwise you'd prewarm the wrong address and not notice.
  const bad = positional.find((a) => !/^0x[a-fA-F0-9]{40}$/.test(a));
  if (bad) {
    logger.error('prewarm', `invalid wallet argument "${bad}" (expected 0x + 40 hex) — aborting`);
    process.exit(1);
  }
  return (positional[0] as Address | undefined) ?? getWalletClient().account.address;
}

async function main(): Promise<void> {
  const wallet = pickWallet();
  const force = process.argv.includes('--force');
  logger.info('prewarm', `wallet ${wallet}${force ? ' (force)' : ''}`);

  const res = await prewarm(wallet, {
    force,
    onProgress: ({ done, total, eventId, status }) => {
      logger.info('prewarm', `[${done}/${total}] ${eventId} → ${status}`);
    },
  });

  logger.info('prewarm', '--- summary ---');
  for (const r of res.results) {
    const timing = r.ms !== undefined ? ` ${r.ms}ms attempts=${r.attempts}` : '';
    logger.info('prewarm', `  ${r.eventId}: ${r.status}${timing}${r.error ? ` (${r.error})` : ''}`);
  }
  logger.info(
    'prewarm',
    `total ${res.total}: ${res.generated} generated / ${res.skipped} skipped / ${res.failed} failed in ${res.ms}ms`
  );

  if (res.failed > 0) process.exit(1);
}

main().catch((err) => {
  logger.error('prewarm', String(err));
  process.exit(1);
});
