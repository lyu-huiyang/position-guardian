/**
 * Minimal LLM round-trip check: call the gateway once, force the tool, and
 * validate the tool_use input against StrategyMatrixEntrySchema.
 * Run: `pnpm llm:test`. (Canonical prompt + retry live in T2.1, not here.)
 */
import './load-local-env'; // must precede the client import (reads env at load)
import { claude, ANTHROPIC_MODEL } from '@/lib/llm/client';
import { generateStrategyMatrixEntryTool } from '@/lib/llm/tools';
import { parseLlmOutput, StrategyMatrixEntrySchema } from '@/lib/types';
import { logger } from '@/lib/logger';

const SYSTEM = `You are a DeFi risk-avoidance strategy planner. Given a wallet's positions, market context, and a risk event, produce EXACTLY 3 avoidance strategies ranked 1 (conservative) to 3 (aggressive), then call the generate_strategy_matrix_entry tool with the result.
Constraints:
- Use ONLY these de-risking actions: swap | remove_liquidity | withdraw | repay (never supply/borrow).
- Express all amounts as percentages of existing quantities (params per action).
- Each strategy has 0-5 steps.
- All natural-language fields (name, rationale, human_readable_brief, expected_outcome, risk_warning) MUST be Simplified Chinese.
- Output only the tool call.`;

const USER = JSON.stringify(
  {
    wallet_positions: {
      wallet: '0x44ad14ea47B2dF4fbb1dE45c3159d878F8220163',
      total_value_usd: 250000,
      positions: [
        {
          id: 'pos_001',
          type: 'lending',
          protocol: 'aave_v3',
          supplied: [{ symbol: 'wstETH', amount: 50, value_usd: 180000 }],
          borrowed: [{ symbol: 'USDT', amount: 80000, value_usd: 80000 }],
          health_factor: 1.7,
        },
      ],
      idle_balances: [],
    },
    market: { wsteth_eth_market_rate: 1.15, note: 'wstETH market price dislocating' },
    event: {
      id: 'evt_wsteth_depeg',
      name: 'wstETH/ETH depeg > 3%',
      affected_tokens: ['wstETH', 'stETH'],
      description: 'wstETH price dislocation vs ETH; peg may recover.',
    },
  },
  null,
  2
);

async function main(): Promise<void> {
  const t0 = Date.now();
  const res = await claude.messages.create({
    model: ANTHROPIC_MODEL,
    max_tokens: 4096,
    // NOTE: claude-opus-4-8 (this gateway) rejects `temperature` as deprecated.
    system: SYSTEM,
    tools: [generateStrategyMatrixEntryTool],
    tool_choice: { type: 'tool', name: 'generate_strategy_matrix_entry' },
    messages: [{ role: 'user', content: USER }],
  });
  const ms = Date.now() - t0;

  logger.info(
    'test-llm',
    `model=${res.model} stop=${res.stop_reason} ${ms}ms in=${res.usage.input_tokens} out=${res.usage.output_tokens}`
  );

  const toolUse = res.content.find((b) => b.type === 'tool_use');
  if (!toolUse || toolUse.type !== 'tool_use') {
    logger.error('test-llm', 'no tool_use block returned');
    process.exit(1);
  }

  const parsed = parseLlmOutput(StrategyMatrixEntrySchema, toolUse.input);
  if (!parsed.ok) {
    logger.error('test-llm', `schema validation FAILED:\n  ${parsed.errors.join('\n  ')}`);
    process.exit(1);
  }

  const e = parsed.data;
  logger.info('test-llm', `OK — event=${e.event_id} severity=${e.severity} strategies=${e.strategies.length}`);
  for (const s of e.strategies) {
    logger.info(
      'test-llm',
      `  rank ${s.rank} "${s.name}" steps=${s.steps.length} preserve=${s.expected_value_preserved_pct}`
    );
  }
}

main().catch((err) => {
  logger.error('test-llm', String(err));
  process.exit(1);
});
