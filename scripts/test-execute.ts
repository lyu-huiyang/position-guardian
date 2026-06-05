/**
 * T2.6 verification: execute the golden rank-1 strategy end-to-end.
 *
 *   pnpm exec:run --dry   → build plan + T2.5 simulate only, NO on-chain send
 *                           (0 virtual blocks — safe on a near-full free vnet)
 *   pnpm exec:run         → really sign + send via the test key, print Explorer
 *                           links, record history, assert positions changed
 *                           (consumes ~2 virtual blocks)
 */
import './load-local-env';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getWalletClient } from '@/lib/chain/clients';
import { fetchFromChain } from '@/lib/positions/fetchFromChain';
import { buildExecution, makeContext } from '@/lib/strategy/buildExecution';
import { simulateStrategyTxs } from '@/lib/chain/simulate';
import { executePlan } from '@/lib/execution/executePlan';
import { recordExecution } from '@/lib/db/executions';
import { clearCachedPositions } from '@/lib/db/positions';
import { parseOrThrow, StrategyMatrixEntrySchema, type LendingPosition, type LpV2Position, type Strategy } from '@/lib/types';
import { logger } from '@/lib/logger';
import { makeChecker } from './test-util';

// After the golden path repays all USDT, repaying again reverts (no debt) — a
// clean on-chain revert to verify executePlan stops at the failing step.
const FAIL_STRATEGY: Strategy = {
  rank: 1,
  name: 'fail-test',
  rationale: 'repay USDT when no debt remains → on-chain revert (verifies stop-on-revert)',
  steps: [
    {
      step: 1,
      action: 'repay',
      protocol: 'aave_v3',
      position_id: 'pos_001',
      params: { token: 'USDT', amount_pct_of_debt: 1 },
      expected_outcome: 'repay USDT (no debt → revert)',
    },
  ],
  expected_value_preserved_pct: 0.9,
  estimated_gas_usd: 15,
  estimated_execution_time_sec: 15,
};

const { check, failedCount } = makeChecker('exec-test');

function debtUsd(p: LendingPosition | undefined): number {
  return p ? p.borrowed.reduce((s, b) => s + b.value_usd, 0) : 0;
}

async function main(): Promise<void> {
  const dry = process.argv.includes('--dry');
  const failMode = process.argv.includes('--fail');
  const walletClient = getWalletClient();
  const wallet = walletClient.account.address;

  if (failMode) {
    const positions = await fetchFromChain(wallet);
    const txs = await buildExecution(FAIL_STRATEGY, makeContext(wallet, positions));
    logger.info('exec-test', `--fail: executing ${txs.length} tx(s) expected to revert`);
    const run = await executePlan(txs, walletClient, {
      onProgress: ({ index, total, label, status }) =>
        logger.info('exec-test', `[${index + 1}/${total}] ${label}: ${status}`),
    });
    logger.info('exec-test', `result: status=${run.status} failedStep=${run.failedStep ?? '-'} error=${run.error ?? '-'}`);
    check('execution stopped on revert (status failed)', run.status === 'failed');
    check('failedStep is 0', run.failedStep === 0);
    if (failedCount() > 0) process.exit(1);
    logger.info('exec-test', 'fail-case checks passed');
    return;
  }

  const entry = parseOrThrow(
    StrategyMatrixEntrySchema,
    JSON.parse(readFileSync(join(process.cwd(), 'data/fixtures/golden-wsteth-depeg.json'), 'utf8')),
    'golden-fixture'
  );
  const rank1 = entry.strategies.find((s) => s.rank === 1);
  if (!rank1) throw new Error('no rank 1 in golden fixture');

  const before = await fetchFromChain(wallet);
  const txs = await buildExecution(rank1, makeContext(wallet, before));
  logger.info('exec-test', `built ${txs.length} tx(s) for golden rank-1:`);
  for (const [i, t] of txs.entries()) logger.info('exec-test', `  ${i + 1}. ${t.action} — ${t.label}`);

  // Pre-flight simulation (0 blocks) — same gate the UI shows before signing.
  const sim = await simulateStrategyTxs(txs, wallet, rank1);
  logger.info('exec-test', `simulate: mode=${sim.mode} ok=${sim.ok} gasUsd=${sim.totalGasUsd.toFixed(2)}`);
  check('golden rank-1 simulates ok', sim.ok === true, sim.error);

  if (dry) {
    logger.info('exec-test', 'DRY run — not sending (0 virtual blocks consumed). Real run: `pnpm exec:run`.');
    if (failedCount() > 0) process.exit(1);
    logger.info('exec-test', 'dry checks passed');
    return;
  }

  // Real on-chain execution (~2 blocks).
  const run = await executePlan(txs, walletClient, {
    onProgress: ({ index, total, label, hash, status }) =>
      logger.info('exec-test', `[${index + 1}/${total}] ${label}: ${status}${hash ? ` ${hash}` : ''}`),
  });
  const explorer = process.env.TENDERLY_EXPLORER_URL ?? '';
  for (const h of run.txHashes) logger.info('exec-test', `  ${explorer}/tx/${h}`);
  check('execution succeeded', run.status === 'success', run.error);

  recordExecution({
    wallet,
    eventId: entry.event_id,
    rank: rank1.rank,
    steps: rank1.steps,
    txHashes: run.txHashes,
    status: run.status,
  });
  clearCachedPositions(wallet); // execution mutated balances; drop stale cache (C3)

  const after = await fetchFromChain(wallet);
  const debtBefore = debtUsd(before.positions.find((p): p is LendingPosition => p.type === 'lending'));
  const debtAfter = debtUsd(after.positions.find((p): p is LendingPosition => p.type === 'lending'));
  const lpBefore = (before.positions.find((p): p is LpV2Position => p.type === 'lp_v2'))?.lp_token_balance ?? 0;
  const lpAfter = (after.positions.find((p): p is LpV2Position => p.type === 'lp_v2'))?.lp_token_balance ?? 0;
  logger.info('exec-test', `debt $${Math.round(debtBefore)}→$${Math.round(debtAfter)}, Curve LP ${lpBefore.toFixed(2)}→${lpAfter.toFixed(2)}`);
  check('AAVE debt decreased', debtAfter < debtBefore);
  check('Curve LP decreased', lpAfter < lpBefore);

  if (failedCount() > 0) {
    logger.error('exec-test', `${failedCount()} check(s) failed`);
    process.exit(1);
  }
  logger.info('exec-test', 'all checks passed');
}

main().catch((err) => {
  logger.error('exec-test', String(err));
  process.exit(1);
});
