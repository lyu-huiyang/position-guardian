import { z } from 'zod';
import { TokenSymbolSchema } from './tokens';
import { UnixTimestampSchema } from './common';

// 事件 ID（与 docs/risk-events.md 中的定义一致）
export const RiskEventIdSchema = z.enum([
  'evt_wsteth_depeg',
  'evt_usdc_depeg',
  'evt_aave_utilization_spike',
  'evt_lido_slashing',
  'evt_oracle_deviation',
]);
export type RiskEventId = z.infer<typeof RiskEventIdSchema>;

// 严重程度
export const SeveritySchema = z.enum(['low', 'medium', 'high', 'critical']);
export type Severity = z.infer<typeof SeveritySchema>;

// 静态目录项（项目内置，不变）
export const RiskEventDefSchema = z.object({
  id: RiskEventIdSchema,
  name: z.string(), // 中文 + 英文都可
  description: z.string(),
  affected_tokens: z.array(TokenSymbolSchema),
  downstream_impact: z.array(z.string()), // 描述性条目，给 LLM 看
  historical_reference: z.string(),
});
export type RiskEventDef = z.infer<typeof RiskEventDefSchema>;

// 一次具体触发（带时间戳和可选参数）
export const RiskEventTriggerSchema = z.object({
  event_id: RiskEventIdSchema,
  triggered_at: UnixTimestampSchema,
  // 可选参数（不同事件不同），demo 时可以传具体数值
  params: z.record(z.string(), z.union([z.number(), z.string()])).optional(),
});
export type RiskEventTrigger = z.infer<typeof RiskEventTriggerSchema>;
