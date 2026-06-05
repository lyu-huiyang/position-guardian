/**
 * Sanity check: every example JSON in docs/data-contracts.md must pass its zod
 * schema. Examples are copied verbatim from the doc (chain_id 7357, rank-1 swap
 * to USDT). Run: `pnpm verify:schemas` (or `tsx scripts/verify-schemas.ts`).
 */
import type { ZodTypeAny } from 'zod';
import { WalletPositionsSchema, StrategyMatrixEntrySchema } from '@/lib/types';
import { logger } from '@/lib/logger';

// --- docs/data-contracts.md §3 WalletPositions 示例 ---
const walletPositionsExample: unknown = {
  wallet: '0x1234567890abcdef1234567890abcdef12345678',
  fetched_at: 1735300000,
  chain_id: 7357,
  total_value_usd: 487000,
  idle_balances: [
    {
      symbol: 'USDC',
      address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
      amount: 5000,
      value_usd: 5000,
    },
  ],
  positions: [
    {
      id: 'pos_001',
      type: 'lending',
      protocol: 'aave_v3',
      chain_id: 7357,
      supplied: [
        {
          symbol: 'wstETH',
          address: '0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0',
          amount: 50,
          value_usd: 180000,
        },
        {
          symbol: 'USDC',
          address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
          amount: 50000,
          value_usd: 50000,
        },
      ],
      borrowed: [
        {
          symbol: 'USDT',
          address: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
          amount: 80000,
          value_usd: 80000,
        },
      ],
      health_factor: 1.85,
      ltv: 0.347,
      liquidation_threshold: 0.75,
      value_usd: 150000,
    },
    {
      id: 'pos_002',
      type: 'lp_v2',
      protocol: 'curve',
      chain_id: 7357,
      pool_address: '0x828b154032950C8ff7CF8085D841723Db2696056',
      pool_name: 'stETH/ETH',
      lp_token_balance: 12.5,
      composition: { stETH: 0.51, WETH: 0.49 },
      value_usd: 95000,
    },
    {
      id: 'pos_003',
      type: 'lp_v3',
      protocol: 'uniswap_v3',
      chain_id: 7357,
      token_id: 789012,
      pool_address: '0x88e6A0c2dDD26FEEb64F039a2c41296FcB3f5640',
      token0: 'USDC',
      token1: 'WETH',
      fee_tier: 500,
      tick_lower: 200000,
      tick_upper: 210000,
      in_range: true,
      liquidity_usd: 162000,
      fees_unclaimed_usd: 1200,
    },
  ],
};

// --- docs/data-contracts.md §6 StrategyMatrixEntry 示例 ---
const strategyMatrixEntryExample: unknown = {
  event_id: 'evt_wsteth_depeg',
  affected_position_ids: ['pos_001', 'pos_002'],
  total_exposure_usd: 186000,
  exposure_pct: 0.382,
  severity: 'high',
  human_readable_brief:
    '你的钱包中 38.2% 的资产（约 $186K）暴露于 wstETH 脱锚风险——主要是 AAVE 上抵押的 50 枚 wstETH 和 Curve 上的 wstETH/ETH LP。Curve 池子目前流动性尚可（TVL $120M），建议优先撤 LP 再处理 AAVE 抵押。我为你准备了三套方案，从稳健到激进。',
  strategies: [
    {
      rank: 1,
      name: '稳健撤退',
      rationale: 'Curve 池流动性尚足时优先撤 LP，损失最小',
      expected_value_preserved_pct: 0.94,
      estimated_gas_usd: 85,
      estimated_execution_time_sec: 45,
      steps: [
        {
          step: 1,
          action: 'remove_liquidity',
          protocol: 'curve',
          position_id: 'pos_002',
          params: { amount_pct: 1.0, prefer_token: 'WETH', min_received_pct_of_quote: 0.97 },
          expected_outcome: '撤出 LP，主要获得 ETH',
        },
        {
          step: 2,
          action: 'swap',
          protocol: 'uniswap_v3',
          params: { from_token: 'WETH', to_token: 'USDT', amount_pct_of_balance: 1.0, max_slippage_bps: 50 },
          expected_outcome: 'ETH 换成 USDT，用于偿还 USDT 借款',
        },
        {
          step: 3,
          action: 'repay',
          protocol: 'aave_v3',
          position_id: 'pos_001',
          params: { token: 'USDT', amount_pct_of_debt: 0.5 },
          expected_outcome: '还掉一半 AAVE 借款',
        },
        {
          step: 4,
          action: 'withdraw',
          protocol: 'aave_v3',
          position_id: 'pos_001',
          params: { token: 'wstETH', amount_pct_of_supplied: 0.6 },
          expected_outcome: '撤出 60% wstETH 抵押',
        },
      ],
    },
    {
      rank: 2,
      name: '部分对冲',
      rationale: '保留长期 wstETH 仓位，仅撤短期受影响部分',
      expected_value_preserved_pct: 0.91,
      estimated_gas_usd: 50,
      estimated_execution_time_sec: 30,
      risk_warning: '保留的 wstETH 敞口若进一步脱锚仍会损失',
      steps: [
        {
          step: 1,
          action: 'remove_liquidity',
          protocol: 'curve',
          position_id: 'pos_002',
          params: { amount_pct: 0.5, prefer_token: 'WETH', min_received_pct_of_quote: 0.97 },
          expected_outcome: '撤出 50% Curve LP',
        },
        {
          step: 2,
          action: 'repay',
          protocol: 'aave_v3',
          position_id: 'pos_001',
          params: { token: 'USDT', amount_pct_of_debt: 0.3 },
          expected_outcome: '还掉 30% AAVE 借款，降低杠杆',
        },
      ],
    },
    {
      rank: 3,
      name: '全面清仓',
      rationale: '事件可能严重升级时的最终保险',
      expected_value_preserved_pct: 0.88,
      estimated_gas_usd: 220,
      estimated_execution_time_sec: 90,
      risk_warning: '清仓成本最高；若事件未升级，错过反弹',
      steps: [
        {
          step: 1,
          action: 'remove_liquidity',
          protocol: 'curve',
          position_id: 'pos_002',
          params: { amount_pct: 1.0, prefer_token: 'WETH', min_received_pct_of_quote: 0.95 },
          expected_outcome: '全部撤出 Curve LP',
        },
        {
          step: 2,
          action: 'repay',
          protocol: 'aave_v3',
          position_id: 'pos_001',
          params: { token: 'USDT', amount_pct_of_debt: 1.0 },
          expected_outcome: '清空 AAVE 借款',
        },
        {
          step: 3,
          action: 'withdraw',
          protocol: 'aave_v3',
          position_id: 'pos_001',
          params: { token: 'wstETH', amount_pct_of_supplied: 1.0 },
          expected_outcome: '撤回全部 wstETH',
        },
        {
          step: 4,
          action: 'swap',
          protocol: 'uniswap_v3',
          params: { from_token: 'wstETH', to_token: 'USDC', amount_pct_of_balance: 1.0, max_slippage_bps: 100 },
          expected_outcome: 'wstETH 全部换为 USDC',
        },
      ],
    },
  ],
};

interface Case {
  name: string;
  schema: ZodTypeAny;
  data: unknown;
}

const cases: Case[] = [
  { name: 'WalletPositions example (§3)', schema: WalletPositionsSchema, data: walletPositionsExample },
  { name: 'StrategyMatrixEntry example (§6)', schema: StrategyMatrixEntrySchema, data: strategyMatrixEntryExample },
];

let failed = 0;
for (const c of cases) {
  const result = c.schema.safeParse(c.data);
  if (result.success) {
    logger.info('verify-schemas', `✓ ${c.name}`);
  } else {
    failed++;
    logger.error('verify-schemas', `✗ ${c.name}`);
    for (const issue of result.error.issues) {
      logger.error('verify-schemas', `    ${issue.path.join('.')}: ${issue.message}`);
    }
  }
}

if (failed > 0) {
  logger.error('verify-schemas', `${failed} example(s) failed schema validation.`);
  process.exit(1);
}

logger.info('verify-schemas', 'All examples pass');
