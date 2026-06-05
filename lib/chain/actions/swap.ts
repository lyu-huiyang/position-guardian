import { encodeFunctionData, type Address } from 'viem';
import { CONTRACTS, UNIV3_SWAP_ROUTER_02_ABI } from '@/lib/chain/abis';
import { TOKEN_ADDRESSES } from '@/lib/types';
import type { ResolvedSwap, TransactionRequest } from './types';

/**
 * Single-hop swap via Uniswap V3 SwapRouter02 (rule A: swaps ALWAYS route
 * through Uniswap regardless of the step's `protocol` field). Approval of
 * `fromToken` for the router is handled by buildExecution's allowance check.
 */
export function buildSwap(r: ResolvedSwap, wallet: Address): TransactionRequest[] {
  const data = encodeFunctionData({
    abi: UNIV3_SWAP_ROUTER_02_ABI,
    functionName: 'exactInputSingle',
    args: [
      {
        tokenIn: TOKEN_ADDRESSES[r.fromToken],
        tokenOut: TOKEN_ADDRESSES[r.toToken],
        fee: r.fee,
        recipient: wallet,
        amountIn: r.amountIn,
        amountOutMinimum: r.amountOutMinimum,
        sqrtPriceLimitX96: 0n,
      },
    ],
  });
  return [
    {
      to: CONTRACTS.UNIV3_SWAP_ROUTER_02,
      data,
      value: 0n,
      action: 'swap',
      label: `Swap ${r.humanIn.toFixed(4)} ${r.fromToken} → ${r.toToken} (Uniswap)`,
    },
  ];
}
