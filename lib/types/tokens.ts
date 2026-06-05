import { z } from 'zod';
import { AddressSchema } from './common';

// === 主网代币地址常量（项目范围内会用到的）===
export const TOKEN_ADDRESSES = {
  WETH: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
  wstETH: '0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0',
  stETH: '0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84',
  USDC: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
  USDT: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
  DAI: '0x6B175474E89094C44Da98b954EedeAC495271d0F',
} as const;

export const TokenSymbolSchema = z.enum([
  'WETH',
  'wstETH',
  'stETH',
  'USDC',
  'USDT',
  'DAI',
]);
export type TokenSymbol = z.infer<typeof TokenSymbolSchema>;

// 代币持有量描述（用于仓位结构）
export const TokenAmountSchema = z.object({
  symbol: TokenSymbolSchema,
  address: AddressSchema,
  amount: z.number().nonnegative(), // UI 友好量，例: 50.5（不是 bigint wei）
  value_usd: z.number().nonnegative(), // 此持有量当前 USD 估值
});
export type TokenAmount = z.infer<typeof TokenAmountSchema>;
