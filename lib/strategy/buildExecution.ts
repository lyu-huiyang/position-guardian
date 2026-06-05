/**
 * Compile a whole Strategy into an ordered TransactionRequest[].
 *
 * Resolves each step (pct → absolute), dispatches to the action builder, and
 * inserts ERC20 approve txs only where allowance is insufficient (D-005: most
 * spenders are pre-approved in setup, so the demo path signs just the actions).
 * Maintains a running balance so a later "swap 100% of balance" of a token
 * produced by an earlier step resolves to the right amount (demo-grade estimate;
 * exact amounts are validated by T2.5 bundle simulation).
 */
import { encodeFunctionData, erc20Abi, maxUint256, type Address } from 'viem';
import { publicClient } from '@/lib/chain/clients';
import { CONTRACTS } from '@/lib/chain/abis';
import { TOKEN_ADDRESSES, type TokenSymbol, type Strategy, type WalletPositions } from '@/lib/types';
import { resolveStep } from './resolve';
import { buildRepay } from '@/lib/chain/actions/repay';
import { buildWithdraw } from '@/lib/chain/actions/withdraw';
import { buildSwap } from '@/lib/chain/actions/swap';
import { buildRemoveLiquidity } from '@/lib/chain/actions/removeLiquidity';
import type { ExecutionContext, TransactionRequest } from '@/lib/chain/actions/types';

// A swap's output amount is only a PRICE_USD-based estimate (real output depends
// on pool price/slippage, unknowable at build time). Credit it to the running
// balance with a haircut so a LATER "100% of balance" swap of this token resolves
// an amountIn below the real balance — under-pulling (tiny residual) instead of
// over-pulling and reverting (review C4). Single/terminal swaps are unaffected.
const SWAP_OUTPUT_HAIRCUT = 0.97;

/** Build an ExecutionContext seeded with the wallet's idle balances. */
export function makeContext(wallet: Address, positions: WalletPositions): ExecutionContext {
  const balances = new Map<TokenSymbol, number>();
  for (const b of positions.idle_balances) balances.set(b.symbol, b.amount);
  return { wallet, positions, balances };
}

function applyDelta(ctx: ExecutionContext, token: TokenSymbol, delta: number): void {
  ctx.balances.set(token, (ctx.balances.get(token) ?? 0) + delta);
}

/** Return an approve tx if `wallet`'s allowance for `spender` is below `amount`. */
async function ensureAllowance(
  token: TokenSymbol,
  spender: Address,
  amount: bigint,
  wallet: Address,
  spenderLabel: string
): Promise<TransactionRequest | null> {
  const current = await publicClient.readContract({
    address: TOKEN_ADDRESSES[token],
    abi: erc20Abi,
    functionName: 'allowance',
    args: [wallet, spender],
  });
  if (current >= amount) return null;
  return {
    to: TOKEN_ADDRESSES[token],
    data: encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [spender, maxUint256] }),
    value: 0n,
    action: 'approve',
    label: `Approve ${token} for ${spenderLabel}`,
  };
}

export async function buildExecution(
  strategy: Strategy,
  ctx: ExecutionContext
): Promise<TransactionRequest[]> {
  const txs: TransactionRequest[] = [];
  const steps = [...strategy.steps].sort((a, b) => a.step - b.step);

  for (const step of steps) {
    const r = await resolveStep(step, ctx);
    switch (r.kind) {
      case 'repay': {
        const approve = await ensureAllowance(r.token, CONTRACTS.AAVE_V3_POOL, r.amount, ctx.wallet, 'AAVE (repay)');
        if (approve) txs.push(approve);
        txs.push(...buildRepay(r, ctx.wallet));
        applyDelta(ctx, r.token, -r.humanAmount);
        break;
      }
      case 'withdraw': {
        txs.push(...buildWithdraw(r, ctx.wallet));
        applyDelta(ctx, r.token, r.humanAmount); // collateral returns to wallet
        break;
      }
      case 'swap': {
        const approve = await ensureAllowance(
          r.fromToken,
          CONTRACTS.UNIV3_SWAP_ROUTER_02,
          r.amountIn,
          ctx.wallet,
          'Uniswap SwapRouter'
        );
        if (approve) txs.push(approve);
        txs.push(...buildSwap(r, ctx.wallet));
        applyDelta(ctx, r.fromToken, -r.humanIn);
        applyDelta(ctx, r.toToken, r.humanOut * SWAP_OUTPUT_HAIRCUT);
        break;
      }
      case 'remove_curve': {
        txs.push(...buildRemoveLiquidity(r, ctx.wallet));
        applyDelta(ctx, r.outToken, r.humanOut);
        break;
      }
      case 'remove_univ3': {
        txs.push(...buildRemoveLiquidity(r, ctx.wallet));
        break;
      }
    }
  }
  return txs;
}
