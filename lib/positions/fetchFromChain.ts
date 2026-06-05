/**
 * Read the wallet's positions directly from the Tenderly fork via viem (D-002).
 * Server-side only. Builds and validates a WalletPositions object.
 */
import { formatUnits, erc20Abi, type Address } from 'viem';
import { publicClient } from '@/lib/chain/clients';
import { TOKEN_ADDRESSES, type TokenSymbol } from '@/lib/types/tokens';
import {
  CONTRACTS,
  AAVE_POOL_ABI,
  AAVE_DATA_PROVIDER_ABI,
  CURVE_POOL_ABI,
  UNIV3_POOL_ABI,
  UNIV3_NPM_ABI,
} from '@/lib/chain/abis';
import { PRICE_USD } from '@/lib/chain/prices';
import { logger } from '@/lib/logger';
import {
  parseOrThrow,
  WalletPositionsSchema,
  type WalletPositions,
  type Position,
  type LendingPosition,
  type LpV2Position,
  type LpV3Position,
  type TokenAmount,
} from '@/lib/types';

const CHAIN_ID = 7357 as const;
const DECIMALS: Record<TokenSymbol, number> = {
  WETH: 18,
  wstETH: 18,
  stETH: 18,
  USDC: 6,
  USDT: 6,
  DAI: 18,
};
const IDLE_TOKENS: TokenSymbol[] = ['wstETH', 'stETH', 'WETH', 'USDC', 'USDT'];
const DUST = 0.0001;

function usd(symbol: TokenSymbol, amount: number): number {
  return amount * (PRICE_USD[symbol] ?? 0);
}

function tokenAmount(symbol: TokenSymbol, amount: number): TokenAmount {
  return { symbol, address: TOKEN_ADDRESSES[symbol], amount, value_usd: usd(symbol, amount) };
}

function symbolOf(addr: string): TokenSymbol {
  const lower = addr.toLowerCase();
  for (const [sym, a] of Object.entries(TOKEN_ADDRESSES)) {
    if (a.toLowerCase() === lower) return sym as TokenSymbol;
  }
  throw new Error(`unknown token address ${addr}`);
}

async function erc20Balance(symbol: TokenSymbol, owner: Address): Promise<number> {
  const raw = await publicClient.readContract({
    address: TOKEN_ADDRESSES[symbol],
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: [owner],
  });
  return Number(formatUnits(raw, DECIMALS[symbol]));
}

async function readLending(owner: Address): Promise<LendingPosition | null> {
  const supplied: TokenAmount[] = [];
  for (const sym of ['wstETH', 'USDC'] as const) {
    const r = await publicClient.readContract({
      address: CONTRACTS.AAVE_DATA_PROVIDER,
      abi: AAVE_DATA_PROVIDER_ABI,
      functionName: 'getUserReserveData',
      args: [TOKEN_ADDRESSES[sym], owner],
    });
    const amount = Number(formatUnits(r[0], DECIMALS[sym])); // currentATokenBalance
    if (amount > DUST) supplied.push(tokenAmount(sym, amount));
  }
  const borrowed: TokenAmount[] = [];
  for (const sym of ['USDT'] as const) {
    const r = await publicClient.readContract({
      address: CONTRACTS.AAVE_DATA_PROVIDER,
      abi: AAVE_DATA_PROVIDER_ABI,
      functionName: 'getUserReserveData',
      args: [TOKEN_ADDRESSES[sym], owner],
    });
    const amount = Number(formatUnits(r[2], DECIMALS[sym])); // currentVariableDebt
    if (amount > DUST) borrowed.push(tokenAmount(sym, amount));
  }
  if (supplied.length === 0 && borrowed.length === 0) return null;

  const acct = await publicClient.readContract({
    address: CONTRACTS.AAVE_V3_POOL,
    abi: AAVE_POOL_ABI,
    functionName: 'getUserAccountData',
    args: [owner],
  });
  const collateralUsd = Number(formatUnits(acct[0], 8));
  const debtUsd = Number(formatUnits(acct[1], 8));
  const liquidationThreshold = Number(acct[3]) / 10000; // bps -> 0..1
  const ltv = Number(acct[4]) / 10000;
  const healthFactor = debtUsd > 0 ? Number(formatUnits(acct[5], 18)) : 999;

  return {
    id: 'pos_001',
    type: 'lending',
    protocol: 'aave_v3',
    chain_id: CHAIN_ID,
    supplied,
    borrowed,
    health_factor: Math.min(healthFactor, 999),
    ltv: Math.min(Math.max(ltv, 0), 1),
    liquidation_threshold: Math.min(Math.max(liquidationThreshold, 0), 1),
    value_usd: collateralUsd - debtUsd,
  };
}

async function readCurve(owner: Address): Promise<LpV2Position | null> {
  const lpRaw = await publicClient.readContract({
    address: CONTRACTS.CURVE_WSTETH_POOL,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: [owner],
  });
  const lpUnits = Number(formatUnits(lpRaw, 18));
  if (lpUnits <= DUST) return null;

  const vprice = await publicClient.readContract({
    address: CONTRACTS.CURVE_WSTETH_POOL,
    abi: CURVE_POOL_ABI,
    functionName: 'get_virtual_price',
  });
  const valueUsd = lpUnits * Number(formatUnits(vprice, 18)) * PRICE_USD.ETH;

  const bal0 = await publicClient.readContract({
    address: CONTRACTS.CURVE_WSTETH_POOL,
    abi: CURVE_POOL_ABI,
    functionName: 'balances',
    args: [0n],
  });
  const bal1 = await publicClient.readContract({
    address: CONTRACTS.CURVE_WSTETH_POOL,
    abi: CURVE_POOL_ABI,
    functionName: 'balances',
    args: [1n],
  });
  const w = Number(formatUnits(bal0, 18)); // WETH (coin 0)
  const s = Number(formatUnits(bal1, 18)); // stETH (coin 1)
  const total = w + s || 1;

  return {
    id: 'pos_002',
    type: 'lp_v2',
    protocol: 'curve',
    chain_id: CHAIN_ID,
    pool_address: CONTRACTS.CURVE_WSTETH_POOL,
    pool_name: 'stETH/ETH',
    lp_token_balance: lpUnits,
    composition: { WETH: w / total, stETH: s / total },
    value_usd: valueUsd,
  };
}

/** Float estimate of a UniV3 position's USD value (display-only, not on-chain exact). */
function estimateUniV3Usd(
  sqrtPriceX96: bigint,
  tickLower: number,
  tickUpper: number,
  liquidity: bigint,
  token0: TokenSymbol,
  token1: TokenSymbol
): number {
  const L = Number(liquidity);
  const sp = Number(sqrtPriceX96) / 2 ** 96;
  const sa = Math.sqrt(1.0001 ** tickLower);
  const sb = Math.sqrt(1.0001 ** tickUpper);
  let amount0 = 0;
  let amount1 = 0;
  if (sp <= sa) {
    amount0 = L * (1 / sa - 1 / sb);
  } else if (sp < sb) {
    amount0 = L * (1 / sp - 1 / sb);
    amount1 = L * (sp - sa);
  } else {
    amount1 = L * (sb - sa);
  }
  const value =
    usd(token0, amount0 / 10 ** DECIMALS[token0]) + usd(token1, amount1 / 10 ** DECIMALS[token1]);
  // Sanity clamp: display value must be a sane non-negative number.
  if (!Number.isFinite(value) || value < 0 || value > 1e9) {
    logger.warn('fetchFromChain', `UniV3 value estimate out of range (${value}); reporting 0`);
    return 0;
  }
  return value;
}

async function readUniV3(owner: Address): Promise<LpV3Position | null> {
  const count = await publicClient.readContract({
    address: CONTRACTS.UNIV3_POSITION_MANAGER,
    abi: UNIV3_NPM_ABI,
    functionName: 'balanceOf',
    args: [owner],
  });
  if (count === 0n) return null;

  const tokenId = await publicClient.readContract({
    address: CONTRACTS.UNIV3_POSITION_MANAGER,
    abi: UNIV3_NPM_ABI,
    functionName: 'tokenOfOwnerByIndex',
    args: [owner, 0n],
  });
  const pos = await publicClient.readContract({
    address: CONTRACTS.UNIV3_POSITION_MANAGER,
    abi: UNIV3_NPM_ABI,
    functionName: 'positions',
    args: [tokenId],
  });
  const token0 = symbolOf(pos[2]);
  const token1 = symbolOf(pos[3]);
  const feeTier = Number(pos[4]);
  const tickLower = Number(pos[5]);
  const tickUpper = Number(pos[6]);
  const liquidity = pos[7];

  const slot0 = await publicClient.readContract({
    address: CONTRACTS.UNIV3_POOL_USDC_WETH_500,
    abi: UNIV3_POOL_ABI,
    functionName: 'slot0',
  });
  const currentTick = Number(slot0[1]);

  return {
    id: 'pos_003',
    type: 'lp_v3',
    protocol: 'uniswap_v3',
    chain_id: CHAIN_ID,
    token_id: Number(tokenId),
    pool_address: CONTRACTS.UNIV3_POOL_USDC_WETH_500,
    token0,
    token1,
    fee_tier: feeTier,
    tick_lower: tickLower,
    tick_upper: tickUpper,
    in_range: currentTick >= tickLower && currentTick < tickUpper,
    liquidity_usd: estimateUniV3Usd(slot0[0], tickLower, tickUpper, liquidity, token0, token1),
    fees_unclaimed_usd: 0,
  };
}

/** Run a read; on failure log and return null so one RPC blip can't blank the dashboard. */
async function safeRead<T>(label: string, fn: () => Promise<T | null>): Promise<T | null> {
  try {
    return await fn();
  } catch (err) {
    logger.warn('fetchFromChain', `${label} read failed, omitting: ${String(err)}`);
    return null;
  }
}

export async function fetchFromChain(wallet: Address): Promise<WalletPositions> {
  // Idle ERC20 balances. Note: the borrowed USDT sits here and nets against the
  // AAVE debt already subtracted from the lending position's value_usd, so the
  // wallet total is economically correct (borrow does not inflate net worth).
  const idleBalances: TokenAmount[] = [];
  let idleUsd = 0;
  for (const sym of IDLE_TOKENS) {
    const bal = (await safeRead(`idle ${sym}`, () => erc20Balance(sym, wallet))) ?? 0;
    if (bal > DUST) {
      idleBalances.push(tokenAmount(sym, bal));
      idleUsd += usd(sym, bal);
    }
  }

  const [lending, curve, univ3] = await Promise.all([
    safeRead('aave', () => readLending(wallet)),
    safeRead('curve', () => readCurve(wallet)),
    safeRead('univ3', () => readUniV3(wallet)),
  ]);
  const positions: Position[] = [lending, curve, univ3].filter(
    (p): p is Position => p !== null
  );

  const positionsUsd = positions.reduce(
    (sum, p) => sum + (p.type === 'lp_v3' ? p.liquidity_usd : p.value_usd),
    0
  );

  const result = {
    wallet,
    fetched_at: Math.floor(Date.now() / 1000),
    chain_id: CHAIN_ID,
    total_value_usd: Math.max(idleUsd + positionsUsd, 0),
    idle_balances: idleBalances,
    positions,
  };
  return parseOrThrow(WalletPositionsSchema, result, 'fetchFromChain');
}
