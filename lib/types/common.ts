import { z } from 'zod';

// 以太坊地址
export const AddressSchema = z
  .string()
  .regex(/^0x[a-fA-F0-9]{40}$/, 'Invalid Ethereum address');
export type Address = z.infer<typeof AddressSchema>;

// 交易 hash
export const TxHashSchema = z
  .string()
  .regex(/^0x[a-fA-F0-9]{64}$/, 'Invalid transaction hash');
export type TxHash = z.infer<typeof TxHashSchema>;

// Unix 秒时间戳
export const UnixTimestampSchema = z.number().int().positive();
export type UnixTimestamp = z.infer<typeof UnixTimestampSchema>;

// 百分比 (0-1)
export const PercentageSchema = z.number().min(0).max(1);
export type Percentage = z.infer<typeof PercentageSchema>;

// 链 ID — fork mainnet，但用自定义 chain id 7357（D-011，避免 MetaMask 与真实主网路由冲突）
export const ChainIdSchema = z.literal(7357);
export type ChainId = z.infer<typeof ChainIdSchema>;

// API 响应统一包装
export const ApiResponseSchema = <T extends z.ZodTypeAny>(dataSchema: T) =>
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), data: dataSchema }),
    z.object({ ok: z.literal(false), error: z.string() }),
  ]);
// 用法: const FooResponseSchema = ApiResponseSchema(FooDataSchema);
