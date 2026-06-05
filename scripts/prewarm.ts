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
  const arg = process.argv.slice(2).find((a) => /^0x[a-fA-F0-9]{40}$/.test(a));
  return (arg as Address | undefined) ?? getWalletClient().account.address;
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
