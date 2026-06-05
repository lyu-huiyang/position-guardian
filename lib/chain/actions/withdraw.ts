import { encodeFunctionData, type Address } from 'viem';
import { CONTRACTS, AAVE_POOL_ABI } from '@/lib/chain/abis';
import { TOKEN_ADDRESSES } from '@/lib/types';
import type { ResolvedWithdraw, TransactionRequest } from './types';

/** AAVE V3 withdraw collateral. No approval (caller withdraws own aTokens). */
export function buildWithdraw(r: ResolvedWithdraw, wallet: Address): TransactionRequest[] {
  const data = encodeFunctionData({
    abi: AAVE_POOL_ABI,
    functionName: 'withdraw',
    args: [TOKEN_ADDRESSES[r.token], r.amount, wallet],
  });
  return [
    {
      to: CONTRACTS.AAVE_V3_POOL,
      data,
      value: 0n,
      action: 'withdraw',
      label: `Withdraw ${r.all ? 'all' : r.humanAmount.toFixed(2)} ${r.token} from AAVE`,
    },
  ];
}
