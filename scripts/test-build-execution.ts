/**
 * T2.4 verification: build TransactionRequest[] from strategies and check the
 * calldata. Three parts:
 *  1) per-action unit checks (hardcoded resolved input → decoded calldata),
 *  2) golden depeg rank-1 e2e: build → 2 txs → each simulates via eth_call,
 *  3) rank-3 structure + approve-insertion (stETH is NOT pre-approved, D-005).
 *
 * Run: `pnpm exec:test`. tsx assertion style (no test framework), exit 1 on fail.
 */
import './load-local-env';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodeFunctionData, erc20Abi, maxUint256, type Address } from 'viem';
import { publicClient, getWalletClient } from '@/lib/chain/clients';
import { fetchFromChain } from '@/lib/positions/fetchFromChain';
import { buildExecution, makeContext } from '@/lib/strategy/buildExecution';
import { buildRepay } from '@/lib/chain/actions/repay';
import { buildWithdraw } from '@/lib/chain/actions/withdraw';
import { buildSwap } from '@/lib/chain/actions/swap';
import { buildRemoveLiquidity } from '@/lib/chain/actions/removeLiquidity';
import { CONTRACTS, AAVE_POOL_ABI, CURVE_POOL_ABI, UNIV3_SWAP_ROUTER_02_ABI } from '@/lib/chain/abis';
import {
  parseOrThrow,
  StrategyMatrixEntrySchema,
  TOKEN_ADDRESSES,
  type Strategy,
} from '@/lib/types';
import { logger } from '@/lib/logger';
import { makeChecker } from './test-util';

const { check, failedCount } = makeChecker('exec-test');
const eq = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function unitTests(wallet: Address): void {
  logger.info('exec-test', '--- per-action unit checks ---');

  const repay = buildRepay(
    { kind: 'repay', token: 'USDT', amount: maxUint256, all: true, humanAmount: 80000 },
    wallet
  );
  const rd = decodeFunctionData({ abi: AAVE_POOL_ABI, data: repay[0].data });
  check('repay → AAVE pool', eq(repay[0].to, CONTRACTS.AAVE_V3_POOL));
  check('repay fn + asset USDT + mode 2', rd.functionName === 'repay' && eq(rd.args[0], TOKEN_ADDRESSES.USDT) && rd.args[2] === 2n);

  const wd = buildWithdraw(
    { kind: 'withdraw', token: 'wstETH', amount: 123n, all: false, humanAmount: 1 },
    wallet
  );
  const wdd = decodeFunctionData({ abi: AAVE_POOL_ABI, data: wd[0].data });
  check('withdraw fn + asset wstETH + to wallet', wdd.functionName === 'withdraw' && eq(wdd.args[0], TOKEN_ADDRESSES.wstETH) && eq(wdd.args[2], wallet));

  const sw = buildSwap(
    { kind: 'swap', fromToken: 'wstETH', toToken: 'USDC', amountIn: 10n, amountOutMinimum: 5n, fee: 3000, humanIn: 1, humanOut: 3600 },
    wallet
  );
  const swd = decodeFunctionData({ abi: UNIV3_SWAP_ROUTER_02_ABI, data: sw[0].data });
  check('swap → SwapRouter02', eq(sw[0].to, CONTRACTS.UNIV3_SWAP_ROUTER_02));
  check('swap exactInputSingle in/out tokens + fee', swd.functionName === 'exactInputSingle' && eq(swd.args[0].tokenIn, TOKEN_ADDRESSES.wstETH) && eq(swd.args[0].tokenOut, TOKEN_ADDRESSES.USDC) && swd.args[0].fee === 3000);

  const rm = buildRemoveLiquidity(
    { kind: 'remove_curve', burnAmount: 100n, coinIndex: 0, minReceived: 90n, outToken: 'WETH', humanOut: 1 },
    wallet
  );
  const rmd = decodeFunctionData({ abi: CURVE_POOL_ABI, data: rm[0].data });
  check('remove_liquidity → Curve pool', eq(rm[0].to, CONTRACTS.CURVE_WSTETH_POOL));
  check('remove_liquidity_one_coin coin index 0 (WETH)', rmd.functionName === 'remove_liquidity_one_coin' && rmd.args[1] === 0n && rmd.args[0] === 100n);
}

async function simulateRaw(tx: { to: Address; data: `0x${string}`; value: bigint }, wallet: Address, label: string): Promise<void> {
  // eth_call is the raw-calldata analog of simulateContract: reverts throw.
  try {
    await publicClient.call({ account: wallet, to: tx.to, data: tx.data, value: tx.value });
    check(`simulate ${label} (eth_call)`, true);
  } catch (err) {
    check(`simulate ${label} (eth_call)`, false, String(err).split('\n')[0]);
  }
}

async function main(): Promise<void> {
  const wallet = getWalletClient().account.address;
  const entry = parseOrThrow(
    StrategyMatrixEntrySchema,
    JSON.parse(readFileSync(join(process.cwd(), 'data/fixtures/golden-wsteth-depeg.json'), 'utf8')),
    'golden-fixture'
  );
  const rank = (n: number): Strategy => {
    const s = entry.strategies.find((x) => x.rank === n);
    if (!s) throw new Error(`no rank ${n}`);
    return s;
  };

  unitTests(wallet);

  logger.info('exec-test', '--- D-005 pre-approval matrix (deterministic) ---');
  const allowance = (token: keyof typeof TOKEN_ADDRESSES, spender: Address) =>
    publicClient.readContract({ address: TOKEN_ADDRESSES[token], abi: erc20Abi, functionName: 'allowance', args: [wallet, spender] });
  const [usdtAave, wstethRouter, stethRouter] = await Promise.all([
    allowance('USDT', CONTRACTS.AAVE_V3_POOL),
    allowance('wstETH', CONTRACTS.UNIV3_SWAP_ROUTER_02),
    allowance('stETH', CONTRACTS.UNIV3_SWAP_ROUTER_02),
  ]);
  check('USDT→AAVE pre-approved', usdtAave > 0n);
  // D-012: SwapRouter spenders are NOT pre-approved (golden rank-1 has no swap);
  // buildExecution inserts the approve at execution time when a swap needs it.
  check('wstETH→SwapRouter NOT pre-approved (D-012)', wstethRouter === 0n);
  check('stETH→SwapRouter NOT pre-approved (D-012)', stethRouter === 0n);

  logger.info('exec-test', '--- golden rank-1 e2e ---');
  const txs1 = await buildExecution(rank(1), makeContext(wallet, await fetchFromChain(wallet)));
  logger.info('exec-test', `rank-1 → ${txs1.length} txs: ${txs1.map((t) => t.action).join(', ')}`);
  check('rank-1 is 2 txs (no approve needed)', txs1.length === 2, `got ${txs1.length}`);
  check('rank-1 order [repay, remove_liquidity]', txs1[0]?.action === 'repay' && txs1[1]?.action === 'remove_liquidity');
  if (txs1[0]) {
    const d0 = decodeFunctionData({ abi: AAVE_POOL_ABI, data: txs1[0].data });
    check('rank-1 step1 repay USDT', d0.functionName === 'repay' && eq(d0.args[0], TOKEN_ADDRESSES.USDT));
  }
  if (txs1[1]) {
    const d1 = decodeFunctionData({ abi: CURVE_POOL_ABI, data: txs1[1].data });
    check('rank-1 step2 remove_liquidity_one_coin WETH (i=0)', d1.functionName === 'remove_liquidity_one_coin' && d1.args[1] === 0n);
  }
  for (const t of txs1) await simulateRaw(t, wallet, t.action);

  logger.info('exec-test', '--- rank-3 structure + approve insertion ---');
  const txs3 = await buildExecution(rank(3), makeContext(wallet, await fetchFromChain(wallet)));
  logger.info('exec-test', `rank-3 → ${txs3.length} txs: ${txs3.map((t) => t.action).join(', ')}`);
  const nonApprove = txs3.filter((t) => t.action !== 'approve').map((t) => t.action);
  check('rank-3 action order (approves aside)', JSON.stringify(nonApprove) === JSON.stringify(['repay', 'remove_liquidity', 'withdraw', 'swap', 'swap']), nonApprove.join(','));
  const approves = txs3.filter((t) => t.action === 'approve');
  // D-012: both swap inputs (wstETH→USDC, stETH→USDC) need a runtime approve to
  // the SwapRouter, so rank-3 inserts exactly 2 approves.
  check('rank-3 inserts 2 approves (wstETH + stETH → SwapRouter, D-012)', approves.length === 2, `${approves.length} approves`);
  for (const a of approves) {
    const ad = decodeFunctionData({ abi: erc20Abi, data: a.data });
    check(
      `approve is wstETH/stETH → SwapRouter`,
      (eq(a.to, TOKEN_ADDRESSES.wstETH) || eq(a.to, TOKEN_ADDRESSES.stETH)) &&
        ad.functionName === 'approve' &&
        eq(ad.args[0] as string, CONTRACTS.UNIV3_SWAP_ROUTER_02)
    );
  }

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
