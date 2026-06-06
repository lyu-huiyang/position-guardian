/**
 * Resolve a strategy step's loose, percentage-based params into absolute,
 * on-chain amounts (bigint). Strict zod schemas enforce the per-action params
 * contract (data-contracts §7): a missing/invalid key throws, so the execution
 * layer never builds garbage calldata.
 */
import { parseUnits, formatUnits, maxUint256 } from 'viem';
import { z } from 'zod';
import { publicClient } from '@/lib/chain/clients';
import { CONTRACTS, CURVE_POOL_ABI, UNIV3_NPM_ABI } from '@/lib/chain/abis';
import { PRICE_USD } from '@/lib/chain/prices';
import { TOKEN_DECIMALS as DEC } from '@/lib/chain/tokens';
import {
  parseOrThrow,
  TokenSymbolSchema,
  type TokenSymbol,
  type StrategyStep,
  type LendingPosition,
  type LpV2Position,
  type LpV3Position,
} from '@/lib/types';
import type { ExecutionContext, ResolvedStep } from '@/lib/chain/actions/types';

// pct ≥ this means "all" → use maxUint256 in calldata (avoids dust remainders).
const ALL_THRESHOLD = 0.999;

const SwapParamsSchema = z.object({
  from_token: TokenSymbolSchema,
  to_token: TokenSymbolSchema,
  amount_pct_of_balance: z.coerce.number().min(0).max(1),
  max_slippage_bps: z.coerce.number().min(0),
});
const RemoveLiquidityParamsSchema = z.object({
  amount_pct: z.coerce.number().min(0).max(1),
  min_received_pct_of_quote: z.coerce.number().min(0).max(1),
  prefer_token: TokenSymbolSchema.optional(),
});
const WithdrawParamsSchema = z.object({
  token: TokenSymbolSchema,
  amount_pct_of_supplied: z.coerce.number().min(0).max(1),
});
const RepayParamsSchema = z.object({
  token: TokenSymbolSchema,
  amount_pct_of_debt: z.coerce.number().min(0).max(1),
});

function toUnits(human: number, token: TokenSymbol): bigint {
  const dec = DEC[token];
  // Truncate (floor) to `dec` decimals rather than round half-up: float error
  // must never resolve to MORE than the wallet holds, or a "100% of balance"
  // swap/repay would over-pull and revert.
  const [int, frac = ''] = human.toFixed(dec + 6).split('.');
  const kept = frac.slice(0, dec);
  return parseUnits((kept ? `${int}.${kept}` : int) as `${number}`, dec);
}

function findLending(ctx: ExecutionContext): LendingPosition {
  const p = ctx.positions.positions.find((x) => x.type === 'lending');
  if (!p) throw new Error('resolve: no AAVE lending position in wallet');
  return p;
}
function findCurve(ctx: ExecutionContext): LpV2Position {
  const p = ctx.positions.positions.find((x) => x.type === 'lp_v2');
  if (!p) throw new Error('resolve: no Curve LP position in wallet');
  return p;
}
function findUniV3(ctx: ExecutionContext): LpV3Position {
  const p = ctx.positions.positions.find((x) => x.type === 'lp_v3');
  if (!p) throw new Error('resolve: no Uniswap V3 position in wallet');
  return p;
}

/** Uniswap V3 fee tier heuristic for a single-hop swap. */
function feeFor(from: TokenSymbol, to: TokenSymbol): number {
  const stable = (t: TokenSymbol) => t === 'USDC' || t === 'USDT' || t === 'DAI';
  if (stable(from) && stable(to)) return 100; // stable↔stable
  if (stable(from) || stable(to)) return 500; // major↔stable
  return 3000; // default
}

export async function resolveStep(step: StrategyStep, ctx: ExecutionContext): Promise<ResolvedStep> {
  switch (step.action) {
    case 'repay': {
      const p = parseOrThrow(RepayParamsSchema, step.params, 'resolve:repay');
      const debt = findLending(ctx).borrowed.find((b) => b.symbol === p.token);
      if (!debt) throw new Error(`resolve:repay no ${p.token} debt`);
      const all = p.amount_pct_of_debt >= ALL_THRESHOLD;
      const idle = ctx.balances.get(p.token) ?? 0;
      // "Repay all" → maxUint256 so AAVE clears the FULL debt incl. accrued
      // interest (no dust), but only when idle funds exceed the debt (setup keeps
      // a buffer, C1); otherwise maxUint256 would pull more than the balance and
      // revert, so fall back to capping at the available balance.
      const fullRepay = all && idle >= debt.amount;
      const humanAmount = Math.min(debt.amount * p.amount_pct_of_debt, idle);
      return {
        kind: 'repay',
        token: p.token,
        amount: fullRepay ? maxUint256 : toUnits(humanAmount, p.token),
        all,
        humanAmount,
      };
    }
    case 'withdraw': {
      const p = parseOrThrow(WithdrawParamsSchema, step.params, 'resolve:withdraw');
      const sup = findLending(ctx).supplied.find((s) => s.symbol === p.token);
      if (!sup) throw new Error(`resolve:withdraw no ${p.token} supplied`);
      const all = p.amount_pct_of_supplied >= ALL_THRESHOLD;
      const humanAmount = sup.amount * p.amount_pct_of_supplied;
      return {
        kind: 'withdraw',
        token: p.token,
        amount: all ? maxUint256 : toUnits(humanAmount, p.token),
        all,
        humanAmount,
      };
    }
    case 'swap': {
      const p = parseOrThrow(SwapParamsSchema, step.params, 'resolve:swap');
      if (p.from_token === p.to_token) {
        throw new Error(`resolve:swap from_token === to_token (${p.from_token}) — no-op swap`);
      }
      const bal = ctx.balances.get(p.from_token) ?? 0;
      const humanIn = bal * p.amount_pct_of_balance;
      if (humanIn <= 0) {
        throw new Error(`resolve:swap zero amount in (no ${p.from_token} balance) — would revert`);
      }
      const humanOut = (humanIn * (PRICE_USD[p.from_token] ?? 0)) / (PRICE_USD[p.to_token] ?? 1);
      const minOut = humanOut * (1 - p.max_slippage_bps / 10_000);
      return {
        kind: 'swap',
        fromToken: p.from_token,
        toToken: p.to_token,
        amountIn: toUnits(humanIn, p.from_token),
        amountOutMinimum: toUnits(Math.max(minOut, 0), p.to_token),
        fee: feeFor(p.from_token, p.to_token),
        humanIn,
        humanOut,
      };
    }
    case 'remove_liquidity': {
      const p = parseOrThrow(RemoveLiquidityParamsSchema, step.params, 'resolve:remove_liquidity');
      if (step.protocol === 'uniswap_v3') {
        const pos = findUniV3(ctx);
        const onchain = await publicClient.readContract({
          address: CONTRACTS.UNIV3_POSITION_MANAGER,
          abi: UNIV3_NPM_ABI,
          functionName: 'positions',
          args: [BigInt(pos.token_id)],
        });
        const liquidity = onchain[7]; // uint128 liquidity
        const burn = (liquidity * BigInt(Math.round(p.amount_pct * 1e6))) / 1_000_000n;
        return { kind: 'remove_univ3', tokenId: pos.token_id, liquidity: burn };
      }
      // Only curve and uniswap_v3 hold LP. ProtocolSchema also permits aave_v3/
      // lido, so guard explicitly rather than silently treating those as Curve
      // (review C5) — a mis-tagged step would otherwise burn the Curve LP.
      if (step.protocol !== 'curve') {
        throw new Error(
          `resolve:remove_liquidity unsupported protocol "${step.protocol}" (expected curve or uniswap_v3)`
        );
      }
      // Curve stETH/ETH plain pool: coins are [WETH (0), stETH (1)].
      const pos = findCurve(ctx);
      const preferToken: TokenSymbol = p.prefer_token ?? 'WETH';
      const coinIndex = preferToken === 'stETH' ? 1 : 0;
      const burnAmount = toUnits(pos.lp_token_balance * p.amount_pct, 'WETH'); // LP token = 18 dec
      const quote = await publicClient.readContract({
        address: CONTRACTS.CURVE_WSTETH_POOL,
        abi: CURVE_POOL_ABI,
        functionName: 'calc_withdraw_one_coin',
        args: [burnAmount, BigInt(coinIndex)],
      });
      const minReceived = (quote * BigInt(Math.round(p.min_received_pct_of_quote * 1e6))) / 1_000_000n;
      const outTokenForBalance: TokenSymbol = coinIndex === 0 ? 'WETH' : 'stETH';
      return {
        kind: 'remove_curve',
        burnAmount,
        coinIndex,
        minReceived,
        outToken: outTokenForBalance,
        humanOut: Number(formatUnits(quote, 18)),
      };
    }
    default: {
      // Exhaustiveness guard — StrategyActionSchema is the 4 actions above.
      const _never: never = step.action;
      throw new Error(`resolve: unsupported action ${String(_never)}`);
    }
  }
}
