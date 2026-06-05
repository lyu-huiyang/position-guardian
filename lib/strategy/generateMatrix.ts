/**
 * Offline layer · single-event strategy generation.
 *
 * Given a wallet's positions + market context + one risk event, calls Claude
 * (forced tool_use) and returns a validated StrategyMatrixEntry. On exhausted
 * retries it returns `entry: null` (the caller — prewarm — decides what to do),
 * while still surfacing timing/usage/raw-input metadata for caching and the
 * transparency panel (T3.5).
 */
import { generateStrategyMatrixEntryTool } from '@/lib/llm/tools';
import { runToolCallWithRetry } from '@/lib/llm/agent-loop';
import { ANTHROPIC_MODEL } from '@/lib/llm/client';
import { STRATEGY_PLANNER_SYSTEM_PROMPT, buildUserMessage } from './prompt';
import {
  StrategyMatrixEntrySchema,
  type StrategyMatrixEntry,
  type WalletPositions,
  type MarketContext,
  type RiskEventDef,
} from '@/lib/types';
import { logger } from '@/lib/logger';

const TOOL_NAME = 'generate_strategy_matrix_entry';

export interface GenerateMatrixResult {
  entry: StrategyMatrixEntry | null; // null ⇒ generation failed (per spec)
  model: string;
  attempts: number;
  ms: number;
  usage: { input: number; output: number };
  rawInput?: unknown; // raw tool_use.input for the transparency panel
}

export async function generateMatrix(
  positions: WalletPositions,
  market: MarketContext,
  event: RiskEventDef
): Promise<GenerateMatrixResult> {
  const res = await runToolCallWithRetry({
    schema: StrategyMatrixEntrySchema,
    system: STRATEGY_PLANNER_SYSTEM_PROMPT,
    tool: generateStrategyMatrixEntryTool,
    toolName: TOOL_NAME,
    userMessage: buildUserMessage(positions, market, event),
    label: `generateMatrix:${event.id}`,
  });

  const meta = {
    model: ANTHROPIC_MODEL,
    attempts: res.attempts,
    ms: res.ms,
    usage: res.usage,
    rawInput: res.rawInput,
  };

  if (!res.ok || !res.data) {
    logger.error(
      'generateMatrix',
      `failed for ${event.id} after ${res.attempts} attempt(s) in ${res.ms}ms`
    );
    return { entry: null, ...meta };
  }

  // Belt-and-suspenders: the LLM may target a different event than requested.
  if (res.data.event_id !== event.id) {
    logger.warn(
      'generateMatrix',
      `event_id mismatch: asked ${event.id}, got ${res.data.event_id} — overriding to requested`
    );
    res.data.event_id = event.id;
  }

  logger.info(
    'generateMatrix',
    `OK ${event.id} severity=${res.data.severity} strategies=${res.data.strategies.length} attempts=${res.attempts} ${res.ms}ms`
  );
  return { entry: res.data, ...meta };
}
