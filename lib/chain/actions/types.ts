/**
 * Execution-layer types. Deliberately co-located in lib/chain (not lib/types/)
 * so the cross-boundary data contracts stay pristine. TransactionRequest is the
 * universal "raw tx" form: it feeds Tenderly simulation (T2.5, {to,data,value,
 * from}) and wagmi sendTransaction (T2.6). `value` is bigint — T2.5 stringifies
 * it when returning over the API.
 */
import type { Address, Hex } from 'viem';
import type { TokenSymbol, StrategyAction } from '@/lib/types';
import type { WalletPositions } from '@/lib/types';

export interface TransactionRequest {
  to: Address;
  data: Hex;
  value: bigint;
  label: string; // human-readable, for the UI signing progress
  action: StrategyAction | 'approve';
}

export interface ExecutionContext {
  wallet: Address;
  positions: WalletPositions;
  /** Running human-unit balances, seeded from idle_balances; mutated as steps
   *  produce/consume tokens so a later "swap 100% of balance" resolves correctly. */
  balances: Map<TokenSymbol, number>;
}

// === Resolved steps (pct already converted to absolute on-chain amounts) ===
// `humanAmount` / `humanIn` / `humanOut` are display-unit estimates used only to
// update the running balance; calldata uses the bigint fields.

export interface ResolvedRepay {
  kind: 'repay';
  token: TokenSymbol;
  amount: bigint; // maxUint256 when `all`
  all: boolean;
  humanAmount: number;
}

export interface ResolvedWithdraw {
  kind: 'withdraw';
  token: TokenSymbol;
  amount: bigint; // maxUint256 when `all`
  all: boolean;
  humanAmount: number;
}

export interface ResolvedSwap {
  kind: 'swap';
  fromToken: TokenSymbol;
  toToken: TokenSymbol;
  amountIn: bigint;
  amountOutMinimum: bigint;
  fee: number;
  humanIn: number;
  humanOut: number;
}

export interface ResolvedRemoveCurve {
  kind: 'remove_curve';
  burnAmount: bigint;
  coinIndex: number; // 0 = WETH, 1 = stETH
  minReceived: bigint;
  outToken: TokenSymbol; // = prefer_token
  humanOut: number;
}

export interface ResolvedRemoveUniV3 {
  kind: 'remove_univ3';
  tokenId: number;
  liquidity: bigint;
  // UniV3 removal outputs two tokens; not fed into the running balance (no
  // strategy in scope swaps a UniV3-removed token afterwards). T2.5 bundle
  // simulation reports the real amounts.
}

export type ResolvedStep =
  | ResolvedRepay
  | ResolvedWithdraw
  | ResolvedSwap
  | ResolvedRemoveCurve
  | ResolvedRemoveUniV3;
