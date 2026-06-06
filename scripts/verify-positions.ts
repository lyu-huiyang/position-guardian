/**
 * Verify the demo wallet's positions via the same path the app uses
 * (fetchFromChain). Run: `pnpm testnet:verify`. Prints a breakdown + total and
 * flags OK when the total lands in the expected band.
 */
import { getWalletClient } from '@/lib/chain/clients';
import { fetchFromChain } from '@/lib/positions/fetchFromChain';
import { logger } from '@/lib/logger';

async function main(): Promise<void> {
  const me = getWalletClient().account.address;
  logger.info('verify', `wallet ${me}`);

  const wp = await fetchFromChain(me);

  logger.info('verify', '--- positions ---');
  for (const p of wp.positions) {
    if (p.type === 'lending') {
      const supplied = p.supplied.map((s) => `${s.amount.toFixed(2)} ${s.symbol}`).join(' + ');
      const borrowed = p.borrowed.map((b) => `${b.amount.toFixed(2)} ${b.symbol}`).join(' + ') || '-';
      logger.info(
        'verify',
        `AAVE   net $${Math.round(p.value_usd)}  HF ${p.health_factor.toFixed(2)}  supplied ${supplied}  borrowed ${borrowed}`
      );
    } else if (p.type === 'lp_v2') {
      logger.info(
        'verify',
        `Curve  $${Math.round(p.value_usd)}  ${p.pool_name} (${p.lp_token_balance.toFixed(2)} LP)`
      );
    } else {
      logger.info(
        'verify',
        `UniV3  $${Math.round(p.liquidity_usd)}  ${p.token0}/${p.token1} ${p.in_range ? 'in-range' : 'out-of-range'} (id ${p.token_id})`
      );
    }
  }
  if (wp.idle_balances.length > 0) {
    logger.info(
      'verify',
      `Idle   ${wp.idle_balances.map((b) => `${b.amount.toFixed(2)} ${b.symbol}`).join(', ')}`
    );
  }

  // Wide band: a fresh vnet forks a different mainnet block, so ETH-denominated
  // positions (wstETH/WETH/stETH) swing the total with the market. The band is a
  // gross-error guard (a fully missing position drops $70k+), not a price check.
  const LOW = 350000;
  const HIGH = 600000;
  const total = wp.total_value_usd;
  const ok = total >= LOW && total <= HIGH;
  logger.info('verify', `TOTAL ≈ $${Math.round(total)}  ${ok ? 'OK' : 'OUT OF BAND ($350K-600K)'}`);
  if (!ok) {
    logger.warn('verify', 'total outside expected band — check setup amounts');
    process.exit(1);
  }
}

main().catch((err) => {
  logger.error('verify', String(err));
  process.exit(1);
});
