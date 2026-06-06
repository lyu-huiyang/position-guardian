/**
 * T2.1 verification: generate a strategy matrix entry for the demo wallet's
 * REAL positions against evt_wsteth_depeg (golden path) and evt_lido_slashing
 * (distinction check), print them for human review, and freeze the depeg entry
 * as the execution-layer golden fixture (D-004).
 *
 * Run: `pnpm strategy:gen-test`            (full run, ~2 calls)
 *      `pnpm strategy:gen-test --force-retry`  (exercise the retry path only)
 *
 * The full 5-event catalog lives in T2.3; this script inlines the two wstETH
 * events it needs (sourced verbatim from docs/risk-events.md).
 */
import './load-local-env'; // must precede the LLM client import
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { getWalletClient } from '@/lib/chain/clients';
import { fetchFromChain } from '@/lib/positions/fetchFromChain';
import { generateMatrix } from '@/lib/strategy/generateMatrix';
import { loadMarketSnapshot } from '@/lib/strategy/prewarm';
import { runToolCallWithRetry } from '@/lib/llm/agent-loop';
import { generateStrategyMatrixEntryTool } from '@/lib/llm/tools';
import { STRATEGY_PLANNER_SYSTEM_PROMPT, buildUserMessage } from '@/lib/strategy/prompt';
import {
  parseOrThrow,
  RiskEventDefSchema,
  StrategyMatrixEntrySchema,
  type RiskEventDef,
  type StrategyMatrixEntry,
  type WalletPositions,
  type MarketContext,
} from '@/lib/types';
import { logger } from '@/lib/logger';

const EVT_DEPEG: RiskEventDef = parseOrThrow(
  RiskEventDefSchema,
  {
    id: 'evt_wsteth_depeg',
    name: 'wstETH/ETH 脱锚 > 3%',
    description:
      'wstETH 相对 ETH 的市场价格偏离超过 3%，通常反映赎回队列拥堵或市场恐慌；属市场性事件，脱锚可能修复。',
    affected_tokens: ['wstETH', 'stETH'],
    downstream_impact: [
      'AAVE 上 wstETH 抵押品估值下降，相关账户 LTV 上升、HF 下降',
      'Curve stETH/ETH 池失衡，套利消耗稳定侧流动性',
      'Uniswap V3 wstETH/ETH 区间仓位 IL 加剧',
    ],
    historical_reference: '2022-06 stETH 折价至 7%（Celsius / 3AC 危机期间）',
  },
  'EVT_DEPEG'
);

const EVT_SLASHING: RiskEventDef = parseOrThrow(
  RiskEventDefSchema,
  {
    id: 'evt_lido_slashing',
    name: 'Lido 验证者大规模 slashing',
    description:
      'Lido 验证者发生大规模 slashing，每枚 wstETH 对应的底层 ETH 数量永久减少；与脱锚不同，价格修复无法弥补这部分价值折损。',
    affected_tokens: ['wstETH', 'stETH'],
    downstream_impact: [
      'wstETH/stETH 内在价值下移，且不可逆',
      'AAVE 上 wstETH 抵押品实际价值缩水，HF 承压',
      '市场对 LST 信心受冲击，可能叠加脱锚',
    ],
    historical_reference: '历史上的 slashing「担忧」事件（LST 重大尾部风险情景）',
  },
  'EVT_SLASHING'
);

function printEntry(tag: string, e: StrategyMatrixEntry, ms: number, attempts: number): void {
  logger.info(
    'gen-test',
    `[${tag}] severity=${e.severity} exposure=$${Math.round(e.total_exposure_usd)} (${(e.exposure_pct * 100).toFixed(1)}%) affected=${e.affected_position_ids.join(',') || '-'} ${ms}ms attempts=${attempts}`
  );
  logger.info('gen-test', `[${tag}] brief: ${e.human_readable_brief}`);
  for (const s of e.strategies) {
    logger.info(
      'gen-test',
      `  rank ${s.rank} "${s.name}" steps=${s.steps.length} preserve=${s.expected_value_preserved_pct} gas=$${s.estimated_gas_usd}`
    );
    logger.info('gen-test', `    rationale: ${s.rationale}`);
    for (const st of s.steps) {
      logger.info(
        'gen-test',
        `    step ${st.step}: ${st.action}@${st.protocol} ${JSON.stringify(st.params)}`
      );
    }
  }
}

/**
 * Exercise the call → validate → retry loop. The first attempt is rejected with
 * a REAL, actionable zod-style error (brief too long) — mirroring how the live
 * retry path feeds specific field errors back — so the model can self-correct.
 */
async function runForceRetry(positions: WalletPositions, market: MarketContext): Promise<void> {
  let seen = 0;
  const flaky = StrategyMatrixEntrySchema.superRefine((val, ctx) => {
    seen += 1;
    if (seen === 1 && val.human_readable_brief.length > 50) {
      ctx.addIssue({
        code: z.ZodIssueCode.too_big,
        type: 'string',
        maximum: 50,
        inclusive: true,
        path: ['human_readable_brief'],
        message: 'String must contain at most 50 character(s)',
      });
    }
  });

  const res = await runToolCallWithRetry({
    schema: flaky,
    system: STRATEGY_PLANNER_SYSTEM_PROMPT,
    tool: generateStrategyMatrixEntryTool,
    toolName: 'generate_strategy_matrix_entry',
    userMessage: buildUserMessage(positions, market, EVT_DEPEG),
    label: 'gen-test:force-retry',
  });

  if (res.ok && res.attempts >= 2) {
    logger.info(
      'gen-test',
      `force-retry PASS: first attempt rejected, recovered after ${res.attempts} attempts (${res.ms}ms)`
    );
  } else {
    logger.error(
      'gen-test',
      `force-retry FAILED: ok=${res.ok} attempts=${res.attempts} (expected ok + ≥2)`
    );
    process.exit(1);
  }
}

async function main(): Promise<void> {
  const wallet = getWalletClient().account.address;
  const forceRetry = process.argv.includes('--force-retry');
  const market = loadMarketSnapshot();

  logger.info('gen-test', `fetching live positions for ${wallet} ...`);
  const positions = await fetchFromChain(wallet);
  logger.info(
    'gen-test',
    `positions: total=$${Math.round(positions.total_value_usd)} count=${positions.positions.length}`
  );

  if (forceRetry) {
    await runForceRetry(positions, market);
    return;
  }

  // 1) Golden path — wstETH depeg.
  const depeg = await generateMatrix(positions, market, EVT_DEPEG);
  if (!depeg.entry) {
    logger.error('gen-test', 'depeg generation FAILED');
    process.exit(1);
  }
  printEntry('depeg', depeg.entry, depeg.ms, depeg.attempts);

  // 2) Distinction check — Lido slashing (should reduce wstETH exposure, not "hold").
  const slash = await generateMatrix(positions, market, EVT_SLASHING);
  if (!slash.entry) {
    logger.error('gen-test', 'slashing generation FAILED');
    process.exit(1);
  }
  printEntry('slashing', slash.entry, slash.ms, slash.attempts);

  // Freeze the depeg entry as the execution-layer golden fixture (D-004) ONLY
  // with an explicit --freeze flag. The execution tests (exec/sim) depend on
  // this fixture, so overwriting it on every gen-test run would silently move
  // their baseline.
  if (process.argv.includes('--freeze')) {
    const dir = join(process.cwd(), 'data/fixtures');
    mkdirSync(dir, { recursive: true });
    const fixturePath = join(dir, 'golden-wsteth-depeg.json');
    writeFileSync(fixturePath, `${JSON.stringify(depeg.entry, null, 2)}\n`);
    logger.info('gen-test', `froze golden depeg fixture → ${fixturePath}`);
  } else {
    logger.info('gen-test', 'skipped fixture freeze (pass --freeze to overwrite golden-wsteth-depeg.json)');
  }

  logger.info(
    'gen-test',
    `timing: depeg ${depeg.ms}ms, slashing ${slash.ms}ms (opus-4-8 ~23s/call observed in T1.5; offline path, acceptable)`
  );
}

main().catch((err) => {
  logger.error('gen-test', String(err));
  process.exit(1);
});
