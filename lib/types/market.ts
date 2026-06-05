import { z } from 'zod';
import { TokenSymbolSchema } from './tokens';
import { AddressSchema, UnixTimestampSchema, PercentageSchema } from './common';

// LLM 推理时需要的"当前市场状态"快照
export const MarketContextSchema = z.object({
  snapshot_at: UnixTimestampSchema,

  // 代币价格（USD）
  prices: z.record(TokenSymbolSchema, z.number().positive()),

  // 关键池子的流动性数据
  pools: z.array(
    z.object({
      address: AddressSchema,
      name: z.string(),
      tvl_usd: z.number().nonnegative(),
      volume_24h_usd: z.number().nonnegative(),
      composition_imbalance: PercentageSchema.optional(), // 偏离平衡的程度
    })
  ),

  // AAVE 市场状态
  aave_markets: z.array(
    z.object({
      asset: TokenSymbolSchema,
      utilization: PercentageSchema,
      supply_apy: z.number(),
      borrow_apy: z.number(),
      ltv_cap: PercentageSchema,
    })
  ),

  // 衍生关键比率
  wsteth_eth_rate: z.number().positive(), // wstETH 兑 ETH 当前汇率（理论 vs 实际）
  wsteth_eth_market_rate: z.number().positive(), // 市场实际成交率
});
export type MarketContext = z.infer<typeof MarketContextSchema>;
