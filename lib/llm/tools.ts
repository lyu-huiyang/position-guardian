import type Anthropic from '@anthropic-ai/sdk';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { StrategyMatrixEntrySchema } from '@/lib/types';

// Derive the tool input schema from the single source of truth (zod schema).
// `$refStrategy: 'none'` inlines all refs so the model sees a flat structure.
// NOTE: use the default jsonSchema7 target (NOT openApi3) — Anthropic requires
// JSON Schema draft 2020-12-compatible tool schemas; openApi3 emits boolean
// `exclusiveMinimum` etc. which the API rejects.
const inputSchema = zodToJsonSchema(StrategyMatrixEntrySchema, {
  $refStrategy: 'none',
});

export const generateStrategyMatrixEntryTool: Anthropic.Tool = {
  name: 'generate_strategy_matrix_entry',
  description:
    "Generate three avoidance strategies (conservative/moderate/aggressive) for a specific risk event affecting the user's wallet positions.",
  input_schema: inputSchema as unknown as Anthropic.Tool.InputSchema,
};
