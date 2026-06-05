import { encodeFunctionData, type Address } from 'viem';
import { CONTRACTS, AAVE_POOL_ABI } from '@/lib/chain/abis';
import { TOKEN_ADDRESSES } from '@/lib/types';
import type { ResolvedRepay, TransactionRequest } from './types';

/** AAVE V3 repay. interestRateMode 2 = variable (matches the demo borrow). */
export function buildRepay(r: ResolvedRepay, wallet: Address): TransactionRequest[] {
  const data = encodeFunctionData({
    abi: AAVE_POOL_ABI,
    functionName: 'repay',
    args: [TOKEN_ADDRESSES[r.token], r.amount, 2n, wallet],
  });
  return [
    {
      to: CONTRACTS.AAVE_V3_POOL,
      data,
      value: 0n,
      action: 'repay',
      label: `Repay ${r.all ? 'all' : r.humanAmount.toFixed(2)} ${r.token} to AAVE`,
    },
  ];
}
