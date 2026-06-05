import { z } from 'zod';
import {
  AddressSchema,
  ChainIdSchema,
  UnixTimestampSchema,
  PercentageSchema,
} from './common';
import { TokenSymbolSchema, TokenAmountSchema } from './tokens';

// 协议枚举（项目范围内）
export const ProtocolSchema = z.enum([
  'aave_v3',
  'curve',
  'uniswap_v3',
  'lido', // wstETH 持有视为 Lido staking 仓位（也可视为 idle，按 demo 需要决定）
]);
export type Protocol = z.infer<typeof ProtocolSchema>;

// === 仓位类型 1: 借贷型（AAVE）===
export const LendingPositionSchema = z.object({
  id: z.string(), // 例: 'pos_001'
  type: z.literal('lending'),
  protocol: z.literal('aave_v3'),
  chain_id: ChainIdSchema,
  supplied: z.array(TokenAmountSchema),
  borrowed: z.array(TokenAmountSchema),
  health_factor: z.number().positive(), // AAVE 健康因子
  ltv: PercentageSchema, // Loan-To-Value 当前值
  liquidation_threshold: PercentageSchema,
  value_usd: z.number(), // 净仓位价值 (supplied_usd - borrowed_usd)
});
export type LendingPosition = z.infer<typeof LendingPositionSchema>;

// === 仓位类型 2: LP v2 / Curve（同质化 LP token）===
export const LpV2PositionSchema = z.object({
  id: z.string(),
  type: z.literal('lp_v2'),
  protocol: z.enum(['curve']),
  chain_id: ChainIdSchema,
  pool_address: AddressSchema,
  pool_name: z.string(), // 例: 'wstETH/ETH'
  lp_token_balance: z.number().nonnegative(),
  composition: z.record(TokenSymbolSchema, PercentageSchema), // 当前池组成比例
  value_usd: z.number().nonnegative(),
});
export type LpV2Position = z.infer<typeof LpV2PositionSchema>;

// === 仓位类型 3: LP v3 / Uniswap V3（NFT 区间仓位）===
export const LpV3PositionSchema = z.object({
  id: z.string(),
  type: z.literal('lp_v3'),
  protocol: z.literal('uniswap_v3'),
  chain_id: ChainIdSchema,
  token_id: z.number().int().positive(), // NFT tokenId
  pool_address: AddressSchema,
  token0: TokenSymbolSchema,
  token1: TokenSymbolSchema,
  fee_tier: z.number().int(), // 100 / 500 / 3000 / 10000
  tick_lower: z.number().int(),
  tick_upper: z.number().int(),
  in_range: z.boolean(), // 当前价格是否在区间内
  liquidity_usd: z.number().nonnegative(), // 仓位总价值
  fees_unclaimed_usd: z.number().nonnegative(),
});
export type LpV3Position = z.infer<typeof LpV3PositionSchema>;

// === Position 联合类型（discriminated by `type`）===
export const PositionSchema = z.discriminatedUnion('type', [
  LendingPositionSchema,
  LpV2PositionSchema,
  LpV3PositionSchema,
]);
export type Position = z.infer<typeof PositionSchema>;

// === 顶层: 钱包完整仓位快照 ===
export const WalletPositionsSchema = z.object({
  wallet: AddressSchema,
  fetched_at: UnixTimestampSchema,
  chain_id: ChainIdSchema,
  total_value_usd: z.number().nonnegative(),
  idle_balances: z.array(TokenAmountSchema), // 钱包里闲置的 token
  positions: z.array(PositionSchema),
});
export type WalletPositions = z.infer<typeof WalletPositionsSchema>;
