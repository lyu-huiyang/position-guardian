/**
 * Generic "call → validate → retry" loop for forced tool_use calls.
 *
 * Calls Claude with a single forced tool, validates the tool_use input against
 * a zod schema, and on failure feeds the zod errors back to the model as a
 * tool_result error and retries (up to `maxRetries`, default 2 → ≤3 calls).
 *
 * Notes (T1.5 gateway findings):
 * - Do NOT pass `temperature`: claude-opus-4-8 rejects it as deprecated (400).
 * - `model` comes from ANTHROPIC_MODEL (lib/llm/client).
 * - Scripts hitting the gateway must `import './load-local-env'` before client.
 */
import type Anthropic from '@anthropic-ai/sdk';
import type { z } from 'zod';
import { claude, ANTHROPIC_MODEL } from './client';
import { parseLlmOutput } from '@/lib/types';
import { logger } from '@/lib/logger';

export interface ToolCallResult<T> {
  ok: boolean;
  data?: T;
  attempts: number; // number of API calls actually made
  ms: number; // wall-clock across all attempts
  usage: { input: number; output: number }; // summed token usage
  rawInput?: unknown; // last tool_use.input seen (for the transparency panel, T3.5)
  errors?: string[]; // zod errors from the final failed attempt
}

export interface ToolCallOptions<S extends z.ZodTypeAny> {
  schema: S;
  system: string;
  tool: Anthropic.Tool;
  toolName: string;
  userMessage: string;
  maxRetries?: number; // default 2 (→ up to 3 calls)
  label?: string; // log scope
}

const RETRY_PREFIX = 'Your previous output failed schema validation with these errors:';

export async function runToolCallWithRetry<S extends z.ZodTypeAny>(
  opts: ToolCallOptions<S>
): Promise<ToolCallResult<z.infer<S>>> {
  const { schema, system, tool, toolName, userMessage } = opts;
  const maxRetries = opts.maxRetries ?? 2;
  const label = opts.label ?? 'agent-loop';

  const messages: Anthropic.MessageParam[] = [{ role: 'user', content: userMessage }];
  const t0 = Date.now();
  let attempts = 0;
  let inTokens = 0;
  let outTokens = 0;
  let lastInput: unknown;
  let lastErrors: string[] = [];

  for (let i = 0; i <= maxRetries; i++) {
    attempts++;
    const res = await claude.messages.create({
      model: ANTHROPIC_MODEL,
      max_tokens: 4096,
      // no `temperature` — opus-4-8 rejects it (T1.5)
      system,
      tools: [tool],
      tool_choice: { type: 'tool', name: toolName },
      messages,
    });
    inTokens += res.usage.input_tokens;
    outTokens += res.usage.output_tokens;

    const toolUse = res.content.find(
      (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use'
    );

    if (!toolUse) {
      logger.warn(label, `attempt ${attempts}: no tool_use block (stop=${res.stop_reason})`);
      if (i >= maxRetries) break;
      messages.push({ role: 'assistant', content: res.content as Anthropic.ContentBlockParam[] });
      messages.push({
        role: 'user',
        content: `You did not call the ${toolName} tool. Call it exactly once with your output and produce no other text.`,
      });
      continue;
    }

    lastInput = toolUse.input;
    const parsed = parseLlmOutput(schema, toolUse.input);
    if (parsed.ok) {
      return {
        ok: true,
        data: parsed.data,
        attempts,
        ms: Date.now() - t0,
        usage: { input: inTokens, output: outTokens },
        rawInput: lastInput,
      };
    }

    lastErrors = parsed.errors;
    logger.warn(label, `attempt ${attempts}: schema validation failed:\n  ${parsed.errors.join('\n  ')}`);
    if (i >= maxRetries) break;

    // Feed the errors back via a tool_result so the model can self-correct.
    messages.push({ role: 'assistant', content: res.content as Anthropic.ContentBlockParam[] });
    messages.push({
      role: 'user',
      content: [
        {
          type: 'tool_result',
          tool_use_id: toolUse.id,
          is_error: true,
          content: `${RETRY_PREFIX}\n${parsed.errors.map((e) => `- ${e}`).join('\n')}\n\nFix these specific problems, keeping the same overall approach. Then call the tool again and output the COMPLETE tool input with ALL required fields — not just the corrected ones. A partial object will fail validation.`,
        },
      ],
    });
  }

  logger.error(label, `exhausted ${attempts} attempts without a valid result`);
  return {
    ok: false,
    attempts,
    ms: Date.now() - t0,
    usage: { input: inTokens, output: outTokens },
    rawInput: lastInput,
    errors: lastErrors,
  };
}
