import { z } from 'zod';

export * from './common';
export * from './tokens';
export * from './positions';
export * from './events';
export * from './market';
export * from './strategy';

/**
 * 跨边界校验：失败抛错（带 context）。用于内部"必须成立"的边界。
 */
export function parseOrThrow<T extends z.ZodTypeAny>(
  schema: T,
  data: unknown,
  context: string = 'unknown'
): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new Error(
      `[${context}] schema validation failed: ${result.error.message}`
    );
  }
  return result.data;
}

/**
 * LLM 输出专用：失败时返回 errors 数组而非抛错，方便把错误反馈回 LLM 重试。
 */
export function parseLlmOutput<T extends z.ZodTypeAny>(
  schema: T,
  data: unknown
): { ok: true; data: z.infer<T> } | { ok: false; errors: string[] } {
  const result = schema.safeParse(data);
  if (!result.success) {
    return {
      ok: false,
      errors: result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    };
  }
  return { ok: true, data: result.data };
}
