/**
 * T2.5 verification: simulate the golden rank-1 strategy and a deliberately
 * reverting strategy. Honors D-006 non-blocking degrade: if Tenderly is
 * reachable we get mode='simulated' (real gas + asset changes and revert
 * detection); if not, mode='estimated' (strategy fallback) — both are acceptable
 * for the golden path, and revert detection is only asserted in 'simulated' mode.
 *
 * Run: `pnpm sim:test`.
 */
import './load-local-env';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getWalletClient } from '@/lib/chain/clients';
import { fetchFromChain } from '@/lib/positions/fetchFromChain';
import { buildExecution, makeContext } from '@/lib/strategy/buildExecution';
import { simulateStrategyTxs } from '@/lib/chain/simulate';
import { parseOrThrow, StrategyMatrixEntrySchema, type Strategy } from '@/lib/types';
import { logger } from '@/lib/logger';

let failed = 0;
function check(name: string, cond: boolean, detail = ''): void {
  if (cond) logger.info('sim-test', `✓ ${name}`);
  else {
    failed++;
    logger.error('sim-test', `✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const FAIL_STRATEGY: Strategy = {
  rank: 1,
  name: 'fail-test',
  rationale: '撤全部 wstETH 抵押但不先还债 → HF 崩溃，必 revert（用于验证 revert 检测）',
  steps: [
    {
      step: 1,
      action: 'withdraw',
      protocol: 'aave_v3',
      position_id: 'pos_001',
      params: { token: 'wstETH', amount_pct_of_supplied: 1 },
      expected_outcome: 'withdraw all wstETH collateral',
    },
  ],
  expected_value_preserved_pct: 0.9,
  estimated_gas_usd: 15,
  estimated_execution_time_sec: 15,
};

async function main(): Promise<void> {
  const wallet = getWalletClient().account.address;
  const entry = parseOrThrow(
    StrategyMatrixEntrySchema,
    JSON.parse(readFileSync(join(process.cwd(), 'data/fixtures/golden-wsteth-depeg.json'), 'utf8')),
    'golden-fixture'
  );
  const rank1 = entry.strategies.find((s) => s.rank === 1);
  if (!rank1) throw new Error('no rank 1 in golden fixture');

  const positions = await fetchFromChain(wallet);

  logger.info('sim-test', '--- golden rank-1 ---');
  const txs1 = await buildExecution(rank1, makeContext(wallet, positions));
  const sim1 = await simulateStrategyTxs(txs1, wallet, rank1);
  logger.info(
    'sim-test',
    `mode=${sim1.mode} ok=${sim1.ok} totalGasUsd=${sim1.totalGasUsd.toFixed(2)} assetChanges=${sim1.assetChanges.length}`
  );
  for (const a of sim1.assetChanges) logger.info('sim-test', `  ${a.direction} ${a.amount} ${a.symbol} ($${a.dollarValue ?? '?'})`);
  for (const t of sim1.txs) logger.info('sim-test', `  tx ${t.action} gasUsed=${t.gasUsed ?? '(est)'}`);
  check('golden rank-1 simulation ok', sim1.ok === true, sim1.error);
  if (sim1.mode === 'simulated') {
    check('simulated mode reports gas', sim1.totalGasUsd > 0);
    check('simulated mode reports asset changes', sim1.assetChanges.length > 0);
  } else {
    logger.warn('sim-test', 'Tenderly unavailable → estimated mode (D-006 degrade); gas/asset checks skipped');
  }

  logger.info('sim-test', '--- deliberate revert (withdraw-all without repay) ---');
  const txsF = await buildExecution(FAIL_STRATEGY, makeContext(wallet, positions));
  const simF = await simulateStrategyTxs(txsF, wallet, FAIL_STRATEGY);
  logger.info('sim-test', `mode=${simF.mode} ok=${simF.ok} failedStep=${simF.failedStep ?? '-'} error=${simF.error ?? '-'}`);
  if (simF.mode === 'simulated') {
    check('reverting strategy detected (ok:false)', simF.ok === false);
    check('reverting strategy reports failedStep', simF.failedStep === 0);
  } else {
    logger.warn('sim-test', 'Tenderly unavailable → cannot verify revert (infra degrade, acceptable per D-006)');
  }

  if (failed > 0) {
    logger.error('sim-test', `${failed} check(s) failed`);
    process.exit(1);
  }
  logger.info('sim-test', 'all checks passed');
}

main().catch((err) => {
  logger.error('sim-test', String(err));
  process.exit(1);
});
