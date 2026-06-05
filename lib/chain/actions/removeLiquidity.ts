import { encodeFunctionData, maxUint128, type Address } from 'viem';
import { CONTRACTS, CURVE_POOL_ABI, UNIV3_NPM_ABI } from '@/lib/chain/abis';
import type { ResolvedRemoveCurve, ResolvedRemoveUniV3, TransactionRequest } from './types';

/**
 * Remove liquidity. Curve: single-coin withdrawal (burns own LP, no approval).
 * Uniswap V3: decreaseLiquidity + collect (two txs; caller owns the NFT, no
 * approval). amount0/1Min = 0 is acceptable on the Tenderly fork demo.
 */
export function buildRemoveLiquidity(
  r: ResolvedRemoveCurve | ResolvedRemoveUniV3,
  wallet: Address
): TransactionRequest[] {
  if (r.kind === 'remove_curve') {
    const data = encodeFunctionData({
      abi: CURVE_POOL_ABI,
      functionName: 'remove_liquidity_one_coin',
      args: [r.burnAmount, BigInt(r.coinIndex), r.minReceived],
    });
    return [
      {
        to: CONTRACTS.CURVE_WSTETH_POOL,
        data,
        value: 0n,
        action: 'remove_liquidity',
        label: `Remove Curve LP → ${r.outToken}`,
      },
    ];
  }

  const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);
  const decrease = encodeFunctionData({
    abi: UNIV3_NPM_ABI,
    functionName: 'decreaseLiquidity',
    args: [{ tokenId: BigInt(r.tokenId), liquidity: r.liquidity, amount0Min: 0n, amount1Min: 0n, deadline }],
  });
  const collect = encodeFunctionData({
    abi: UNIV3_NPM_ABI,
    functionName: 'collect',
    args: [{ tokenId: BigInt(r.tokenId), recipient: wallet, amount0Max: maxUint128, amount1Max: maxUint128 }],
  });
  return [
    {
      to: CONTRACTS.UNIV3_POSITION_MANAGER,
      data: decrease,
      value: 0n,
      action: 'remove_liquidity',
      label: `Decrease Uniswap V3 liquidity (#${r.tokenId})`,
    },
    {
      to: CONTRACTS.UNIV3_POSITION_MANAGER,
      data: collect,
      value: 0n,
      action: 'remove_liquidity',
      label: `Collect Uniswap V3 tokens (#${r.tokenId})`,
    },
  ];
}
