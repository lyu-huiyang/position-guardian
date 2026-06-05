import { z } from 'zod';
import { ProtocolSchema } from './positions';
import { RiskEventIdSchema, SeveritySchema } from './events';
import { AddressSchema, UnixTimestampSchema, PercentageSchema } from './common';

// === Action 枚举（项目内可执行的链上动作）===
// 仅 4 个避险（降敞口）动作，见 D-003。supply/borrow 是加敞口方向，
// 已从枚举删除，使 LLM 物理上无法产出；执行层也只实现这 4 个。
export const StrategyActionSchema = z.enum([
  'swap', // Uniswap V3 swap
  'remove_liquidity', // Curve / Uniswap V3 撤 LP
  'withdraw', // AAVE withdraw（撤抵押）
  'repay', // AAVE 还款
]);
export type StrategyAction = z.infer<typeof StrategyActionSchema>;

// === Step 参数 schema（按 action 区分）===
// 故意保持松散（params 用 record），由执行层根据 action 类型解析
// 严格 discriminated union 会让 LLM 输出难度上升，hackathon 阶段不值得
export const StrategyStepSchema = z.object({
  step: z.number().int().positive(),
  action: StrategyActionSchema,
  protocol: ProtocolSchema,
  position_id: z.string().optional(), // 如果是基于已有仓位的操作
  params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
  expected_outcome: z.string().max(100), // 人类可读，给 UI 展示
});
export type StrategyStep = z.infer<typeof StrategyStepSchema>;

// === 单个策略（一个 event-wallet 对会生成 3 个）===
export const StrategySchema = z.object({
  rank: z.number().int().min(1).max(3), // 1 最稳健，3 最激进
  name: z.string().max(40), // 显示用，如"稳健撤退"
  rationale: z.string().max(200), // 选择此策略的核心理由
  steps: z.array(StrategyStepSchema).min(0).max(5), // min(0)：零敞口场景允许空 steps（D-009）
  expected_value_preserved_pct: PercentageSchema, // 估计保值率
  estimated_gas_usd: z.number().nonnegative(),
  estimated_execution_time_sec: z.number().int().positive(),
  risk_warning: z.string().max(200).optional(), // 此策略的明显风险
});
export type Strategy = z.infer<typeof StrategySchema>;

// === 一个事件对该钱包的完整应对 ===
export const StrategyMatrixEntrySchema = z.object({
  event_id: RiskEventIdSchema,
  affected_position_ids: z.array(z.string()),
  total_exposure_usd: z.number().nonnegative(),
  exposure_pct: PercentageSchema, // 受影响资产占总资产比例
  severity: SeveritySchema,
  strategies: z.array(StrategySchema).length(3), // 严格 3 个
  human_readable_brief: z.string().max(400),
});
export type StrategyMatrixEntry = z.infer<typeof StrategyMatrixEntrySchema>;

// === 顶层: 一个钱包对所有事件的策略矩阵 ===
export const StrategyMatrixSchema = z.object({
  wallet: AddressSchema,
  generated_at: UnixTimestampSchema,
  entries: z.array(StrategyMatrixEntrySchema), // 一般 5 个（对应 5 个事件）
});
export type StrategyMatrix = z.infer<typeof StrategyMatrixSchema>;
