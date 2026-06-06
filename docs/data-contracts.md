# Data Contracts

**所有跨边界数据的权威 schema 定义**。前端 / 后端 / LLM 输出 / DB / 外部 API 调用都必须通过这里定义的 zod schema 校验。

## 总览

### 设计原则
1. **zod schema 是真理**：TS 类型从 schema 推导（`z.infer<typeof XSchema>`），不要手写类型
2. **跨边界必校验**：以下边界**必须**用 `Schema.parse()` 或 `Schema.safeParse()`：
   - LLM 输出 → 业务代码
   - 外部数据（viem 直读 Tenderly RPC（D-002，已弃用 DeBank）/ 预录市场快照 / Tenderly）→ 业务代码
   - 客户端 → API Route
   - DB 读出（JSON 字段）→ 业务代码
3. **内部传递不重复校验**：同一进程内函数间传 `WalletPositions` 类型对象不需要再 parse 一次

### 命名约定
| 类型 | 命名 |
|---|---|
| zod schema | `XSchema`（PascalCase + Schema 后缀） |
| TS 类型 | `X`（直接 `z.infer`） |
| 字面量常量 | `X_VALUES`（如 `SEVERITY_VALUES`） |
| 文件位置 | `lib/types/<domain>.ts`（按领域分文件） |

### 文件组织
```
lib/types/
├── common.ts          # Address / TxHash / 通用工具 schema
├── tokens.ts          # 代币地址常量 + Token schema
├── positions.ts       # 仓位相关 schema
├── events.ts          # RiskEvent / EventTrigger schema
├── market.ts          # MarketContext schema
├── strategy.ts        # Strategy / StrategyMatrix schema
└── index.ts           # 统一 re-export
```

### LLM Tool Schema 同步
LLM tool_use 需要 JSON schema。用 `zod-to-json-schema` 在 `docs/prompts/strategy-planner.md` 定义工具时从同一 zod schema 派生，避免双源不一致：
```typescript
import { zodToJsonSchema } from 'zod-to-json-schema';
const toolInputSchema = zodToJsonSchema(StrategyMatrixEntrySchema);
```

---

## Section 1: 通用基础 schema

### `lib/types/common.ts`

```typescript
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
```

---

## Section 2: 代币

### `lib/types/tokens.ts`

```typescript
import { z } from 'zod';
import { AddressSchema } from './common';

// === 主网代币地址常量（项目范围内会用到的）===
export const TOKEN_ADDRESSES = {
  WETH:   '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
  wstETH: '0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0',
  stETH:  '0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84',
  USDC:   '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
  USDT:   '0xdAC17F958D2ee523a2206206994597C13D831ec7',
  DAI:    '0x6B175474E89094C44Da98b954EedeAC495271d0F',
} as const;

export const TokenSymbolSchema = z.enum([
  'WETH', 'wstETH', 'stETH', 'USDC', 'USDT', 'DAI',
]);
export type TokenSymbol = z.infer<typeof TokenSymbolSchema>;

// 代币持有量描述（用于仓位结构）
export const TokenAmountSchema = z.object({
  symbol: TokenSymbolSchema,
  address: AddressSchema,
  amount: z.number().nonnegative(),    // UI 友好量，例: 50.5（不是 bigint wei）
  value_usd: z.number().nonnegative(), // 此持有量当前 USD 估值
});
export type TokenAmount = z.infer<typeof TokenAmountSchema>;
```

**为什么 `amount` 用 number 不用 bigint**：
- LLM 输入/输出全部用 number（LLM 不擅长 bigint 字符串）
- 链上执行时由 `lib/chain/` 用 `parseUnits(amount.toString(), decimals)` 转 bigint
- 精度损失风险可接受：演示场景金额不会超过 1e9 USD，IEEE 754 双精度浮点足够

---

## Section 3: 仓位

### `lib/types/positions.ts`

```typescript
import { z } from 'zod';
import { AddressSchema, ChainIdSchema, UnixTimestampSchema, PercentageSchema } from './common';
import { TokenSymbolSchema, TokenAmountSchema } from './tokens';

// 协议枚举（项目范围内）
export const ProtocolSchema = z.enum([
  'aave_v3',
  'curve',
  'uniswap_v3',
  'lido',  // wstETH 持有视为 Lido staking 仓位（也可视为 idle，按 demo 需要决定）
]);
export type Protocol = z.infer<typeof ProtocolSchema>;

// === 仓位类型 1: 借贷型（AAVE）===
export const LendingPositionSchema = z.object({
  id: z.string(),                       // 例: 'pos_001'
  type: z.literal('lending'),
  protocol: z.literal('aave_v3'),
  chain_id: ChainIdSchema,
  supplied: z.array(TokenAmountSchema),
  borrowed: z.array(TokenAmountSchema),
  health_factor: z.number().positive(), // AAVE 健康因子
  ltv: PercentageSchema,                // Loan-To-Value 当前值
  liquidation_threshold: PercentageSchema,
  value_usd: z.number(),                // 净仓位价值 (supplied_usd - borrowed_usd)
});
export type LendingPosition = z.infer<typeof LendingPositionSchema>;

// === 仓位类型 2: LP v2 / Curve（同质化 LP token）===
export const LpV2PositionSchema = z.object({
  id: z.string(),
  type: z.literal('lp_v2'),
  protocol: z.enum(['curve']),
  chain_id: ChainIdSchema,
  pool_address: AddressSchema,
  pool_name: z.string(),                // 例: 'stETH/ETH'
  lp_token_balance: z.number().nonnegative(),
  composition: z.record(TokenSymbolSchema, PercentageSchema), // 当前池组成比例
  value_usd: z.number().nonnegative(),
});
export type LpV2Position = z.infer<typeof LpV2PositionSchema>;

// === 仓位类型 3: LP v3 / Uniswap V3（NFT 区间仓位）===
export const LpV3PositionSchema = z.object({
  id: z.string(),
  type: z.literal('lp_v3'),
  protocol: z.literal('uniswap_v3'),
  chain_id: ChainIdSchema,
  token_id: z.number().int().positive(),       // NFT tokenId
  pool_address: AddressSchema,
  token0: TokenSymbolSchema,
  token1: TokenSymbolSchema,
  fee_tier: z.number().int(),                  // 100 / 500 / 3000 / 10000
  tick_lower: z.number().int(),
  tick_upper: z.number().int(),
  in_range: z.boolean(),                       // 当前价格是否在区间内
  liquidity_usd: z.number().nonnegative(),     // 仓位总价值
  fees_unclaimed_usd: z.number().nonnegative(),
});
export type LpV3Position = z.infer<typeof LpV3PositionSchema>;

// === Position 联合类型（discriminated by `type`）===
export const PositionSchema = z.discriminatedUnion('type', [
  LendingPositionSchema,
  LpV2PositionSchema,
  LpV3PositionSchema,
]);
export type Position = z.infer<typeof PositionSchema>;

// === 顶层: 钱包完整仓位快照 ===
export const WalletPositionsSchema = z.object({
  wallet: AddressSchema,
  fetched_at: UnixTimestampSchema,
  chain_id: ChainIdSchema,
  total_value_usd: z.number().nonnegative(),
  idle_balances: z.array(TokenAmountSchema),  // 钱包里闲置的 token
  positions: z.array(PositionSchema),
});
export type WalletPositions = z.infer<typeof WalletPositionsSchema>;
```

### 示例 JSON

```json
{
  "wallet": "0x1234567890abcdef1234567890abcdef12345678",
  "fetched_at": 1735300000,
  "chain_id": 7357,
  "total_value_usd": 487000,
  "idle_balances": [
    {
      "symbol": "USDC",
      "address": "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      "amount": 5000,
      "value_usd": 5000
    }
  ],
  "positions": [
    {
      "id": "pos_001",
      "type": "lending",
      "protocol": "aave_v3",
      "chain_id": 7357,
      "supplied": [
        {
          "symbol": "wstETH",
          "address": "0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0",
          "amount": 50,
          "value_usd": 180000
        },
        {
          "symbol": "USDC",
          "address": "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
          "amount": 50000,
          "value_usd": 50000
        }
      ],
      "borrowed": [
        {
          "symbol": "USDT",
          "address": "0xdAC17F958D2ee523a2206206994597C13D831ec7",
          "amount": 80000,
          "value_usd": 80000
        }
      ],
      "health_factor": 1.85,
      "ltv": 0.347,
      "liquidation_threshold": 0.75,
      "value_usd": 150000
    },
    {
      "id": "pos_002",
      "type": "lp_v2",
      "protocol": "curve",
      "chain_id": 7357,
      "pool_address": "0x828b154032950C8ff7CF8085D841723Db2696056",
      "pool_name": "stETH/ETH",
      "lp_token_balance": 12.5,
      "composition": { "stETH": 0.51, "WETH": 0.49 },
      "value_usd": 95000
    },
    {
      "id": "pos_003",
      "type": "lp_v3",
      "protocol": "uniswap_v3",
      "chain_id": 7357,
      "token_id": 789012,
      "pool_address": "0x88e6A0c2dDD26FEEb64F039a2c41296FcB3f5640",
      "token0": "USDC",
      "token1": "WETH",
      "fee_tier": 500,
      "tick_lower": 200000,
      "tick_upper": 210000,
      "in_range": true,
      "liquidity_usd": 162000,
      "fees_unclaimed_usd": 1200
    }
  ]
}
```

---

## Section 4: 风险事件

### `lib/types/events.ts`

```typescript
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
  name: z.string(),                         // 中文 + 英文都可
  description: z.string(),
  affected_tokens: z.array(TokenSymbolSchema),
  downstream_impact: z.array(z.string()),   // 描述性条目，给 LLM 看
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
```

### 示例

```typescript
// 静态目录中的一项
const wstethDepeg: RiskEventDef = {
  id: 'evt_wsteth_depeg',
  name: 'wstETH/ETH 脱锚 > 3%',
  description: 'wstETH 相对 ETH 的市场价格偏离超过 3%，可能反映赎回队列拥堵或市场恐慌',
  affected_tokens: ['wstETH', 'stETH'],
  downstream_impact: [
    'AAVE 上 wstETH 抵押品估值下降，相关账户 LTV 上升',
    'Curve stETH/ETH 池的失衡，套利交易消耗稳定币侧流动性',
    'Uniswap V3 wstETH/ETH 仓位 IL 加剧',
  ],
  historical_reference: '2022-06 stETH 折价至 7%（Celsius / 3AC 危机期间）',
};

// 一次手动触发（demo 用）
const trigger: RiskEventTrigger = {
  event_id: 'evt_wsteth_depeg',
  triggered_at: 1735300120,
  params: { depeg_pct: 0.045 },  // 当前脱锚 4.5%
};
```

---

## Section 5: 市场上下文

### `lib/types/market.ts`

```typescript
import { z } from 'zod';
import { TokenSymbolSchema } from './tokens';
import { AddressSchema, UnixTimestampSchema, PercentageSchema } from './common';

// LLM 推理时需要的"当前市场状态"快照
export const MarketContextSchema = z.object({
  snapshot_at: UnixTimestampSchema,
  
  // 代币价格（USD）
  prices: z.record(TokenSymbolSchema, z.number().positive()),
  
  // 关键池子的流动性数据
  pools: z.array(z.object({
    address: AddressSchema,
    name: z.string(),
    tvl_usd: z.number().nonnegative(),
    volume_24h_usd: z.number().nonnegative(),
    composition_imbalance: PercentageSchema.optional(), // 偏离平衡的程度
  })),
  
  // AAVE 市场状态
  aave_markets: z.array(z.object({
    asset: TokenSymbolSchema,
    utilization: PercentageSchema,
    supply_apy: z.number(),
    borrow_apy: z.number(),
    ltv_cap: PercentageSchema,
  })),
  
  // 衍生关键比率
  wsteth_eth_rate: z.number().positive(),     // wstETH 兑 ETH 当前汇率（理论 vs 实际）
  wsteth_eth_market_rate: z.number().positive(), // 市场实际成交率
});
export type MarketContext = z.infer<typeof MarketContextSchema>;
```

**数据来源**（以下 DefiLlama 仅生产规划；**demo 不实时拉、走预录快照**，D-007）：
- `prices`：（生产）DefiLlama `/prices/current`
- `pools`：（生产）DefiLlama `/pools`（筛选 Curve + Uniswap 主池）
- `aave_markets`：（生产）DefiLlama `/protocol/aave-v3` 或 AAVE 子图
- **Demo（实际路径）**：静态快照 `data/market-snapshot.json`（演示前生成、不实时拉；shape = `MarketContextSchema`）

---

## Section 6: 策略（核心 — LLM 输出）

### `lib/types/strategy.ts`

```typescript
import { z } from 'zod';
import { TokenSymbolSchema } from './tokens';
import { ProtocolSchema } from './positions';
import { RiskEventIdSchema, SeveritySchema } from './events';
import { AddressSchema, UnixTimestampSchema, PercentageSchema } from './common';

// === Action 枚举（项目内可执行的链上动作）===
// 仅 4 个避险（降敞口）动作，见 D-003。supply/borrow 是加敞口方向，
// 已从枚举删除，使 LLM 物理上无法产出；执行层也只实现这 4 个。
export const StrategyActionSchema = z.enum([
  'swap',              // Uniswap V3 swap
  'remove_liquidity',  // Curve / Uniswap V3 撤 LP
  'withdraw',          // AAVE withdraw（撤抵押）
  'repay',             // AAVE 还款
]);
export type StrategyAction = z.infer<typeof StrategyActionSchema>;

// === Step 参数 schema（按 action 区分）===
// 故意保持松散（params 用 record），由执行层根据 action 类型解析
// 严格 discriminated union 会让 LLM 输出难度上升，hackathon 阶段不值得

export const StrategyStepSchema = z.object({
  step: z.number().int().positive(),
  action: StrategyActionSchema,
  protocol: ProtocolSchema,
  position_id: z.string().optional(),       // 如果是基于已有仓位的操作
  params: z.record(z.string(), z.union([
    z.string(),
    z.number(),
    z.boolean(),
  ])),
  expected_outcome: z.string().max(100),    // 人类可读，给 UI 展示
});
export type StrategyStep = z.infer<typeof StrategyStepSchema>;

// === 单个策略（一个 event-wallet 对会生成 3 个）===
export const StrategySchema = z.object({
  rank: z.number().int().min(1).max(3),     // 1 最稳健，3 最激进
  name: z.string().max(40),                 // 显示用，如"稳健撤退"
  rationale: z.string().max(200),           // 选择此策略的核心理由
  steps: z.array(StrategyStepSchema).min(0).max(5),  // min(0)：零敞口场景允许空 steps（D-009）
  expected_value_preserved_pct: PercentageSchema,  // 估计保值率
  estimated_gas_usd: z.number().nonnegative(),
  estimated_execution_time_sec: z.number().int().positive(),
  risk_warning: z.string().max(200).optional(),    // 此策略的明显风险
});
export type Strategy = z.infer<typeof StrategySchema>;

// === 一个事件对该钱包的完整应对 ===
export const StrategyMatrixEntrySchema = z.object({
  event_id: RiskEventIdSchema,
  affected_position_ids: z.array(z.string()),
  total_exposure_usd: z.number().nonnegative(),
  exposure_pct: PercentageSchema,           // 受影响资产占总资产比例
  severity: SeveritySchema,
  strategies: z.array(StrategySchema).length(3),  // 严格 3 个
  human_readable_brief: z.string().max(400),
});
export type StrategyMatrixEntry = z.infer<typeof StrategyMatrixEntrySchema>;

// === 顶层: 一个钱包对所有事件的策略矩阵 ===
export const StrategyMatrixSchema = z.object({
  wallet: AddressSchema,
  generated_at: UnixTimestampSchema,
  entries: z.array(StrategyMatrixEntrySchema),  // 一般 5 个（对应 5 个事件）
});
export type StrategyMatrix = z.infer<typeof StrategyMatrixSchema>;
```

### 关键约束设计说明
1. **`strategies` 严格 length(3)**：LLM 必须输出 3 个，少了多了 zod 直接拒绝重试
2. **`steps` max(5)**：LLM 容易写出 8-10 步的"宏伟方案"，但 demo 友好和实际可执行要求 1-5 步
3. **`name` / `rationale` / `brief` 限长**：防止 LLM 啰嗦，UI 也好排版
4. **`expected_value_preserved_pct` 必填**：让用户量化对比 3 套策略
5. **`risk_warning` 可选**：rank=1 策略可能无明显风险，留空；rank=2/3 通常应有

### 完整示例 JSON

```json
{
  "event_id": "evt_wsteth_depeg",
  "affected_position_ids": ["pos_001", "pos_002"],
  "total_exposure_usd": 186000,
  "exposure_pct": 0.382,
  "severity": "high",
  "human_readable_brief": "你的钱包中 38.2% 的资产（约 $186K）暴露于 wstETH 脱锚风险——主要是 AAVE 上抵押的 50 枚 wstETH 和 Curve 上的 stETH/ETH LP。Curve 池子目前流动性尚可（TVL $120M），建议优先撤 LP 再处理 AAVE 抵押。我为你准备了三套方案，从稳健到激进。",
  "strategies": [
    {
      "rank": 1,
      "name": "稳健撤退",
      "rationale": "Curve 池流动性尚足时优先撤 LP，损失最小",
      "expected_value_preserved_pct": 0.94,
      "estimated_gas_usd": 85,
      "estimated_execution_time_sec": 45,
      "steps": [
        {
          "step": 1,
          "action": "remove_liquidity",
          "protocol": "curve",
          "position_id": "pos_002",
          "params": {
            "amount_pct": 1.0,
            "prefer_token": "WETH",
            "min_received_pct_of_quote": 0.97
          },
          "expected_outcome": "撤出 LP，主要获得 ETH"
        },
        {
          "step": 2,
          "action": "swap",
          "protocol": "uniswap_v3",
          "params": {
            "from_token": "WETH",
            "to_token": "USDT",
            "amount_pct_of_balance": 1.0,
            "max_slippage_bps": 50
          },
          "expected_outcome": "ETH 换成 USDT，用于偿还 USDT 借款"
        },
        {
          "step": 3,
          "action": "repay",
          "protocol": "aave_v3",
          "position_id": "pos_001",
          "params": {
            "token": "USDT",
            "amount_pct_of_debt": 0.5
          },
          "expected_outcome": "还掉一半 AAVE 借款"
        },
        {
          "step": 4,
          "action": "withdraw",
          "protocol": "aave_v3",
          "position_id": "pos_001",
          "params": {
            "token": "wstETH",
            "amount_pct_of_supplied": 0.6
          },
          "expected_outcome": "撤出 60% wstETH 抵押"
        }
      ]
    },
    {
      "rank": 2,
      "name": "部分对冲",
      "rationale": "保留长期 wstETH 仓位，仅撤短期受影响部分",
      "expected_value_preserved_pct": 0.91,
      "estimated_gas_usd": 50,
      "estimated_execution_time_sec": 30,
      "risk_warning": "保留的 wstETH 敞口若进一步脱锚仍会损失",
      "steps": [
        {
          "step": 1,
          "action": "remove_liquidity",
          "protocol": "curve",
          "position_id": "pos_002",
          "params": { "amount_pct": 0.5, "prefer_token": "WETH", "min_received_pct_of_quote": 0.97 },
          "expected_outcome": "撤出 50% Curve LP"
        },
        {
          "step": 2,
          "action": "repay",
          "protocol": "aave_v3",
          "position_id": "pos_001",
          "params": { "token": "USDT", "amount_pct_of_debt": 0.3 },
          "expected_outcome": "还掉 30% AAVE 借款，降低杠杆"
        }
      ]
    },
    {
      "rank": 3,
      "name": "全面清仓",
      "rationale": "事件可能严重升级时的最终保险",
      "expected_value_preserved_pct": 0.88,
      "estimated_gas_usd": 220,
      "estimated_execution_time_sec": 90,
      "risk_warning": "清仓成本最高；若事件未升级，错过反弹",
      "steps": [
        {
          "step": 1,
          "action": "remove_liquidity",
          "protocol": "curve",
          "position_id": "pos_002",
          "params": { "amount_pct": 1.0, "prefer_token": "WETH", "min_received_pct_of_quote": 0.95 },
          "expected_outcome": "全部撤出 Curve LP"
        },
        {
          "step": 2,
          "action": "repay",
          "protocol": "aave_v3",
          "position_id": "pos_001",
          "params": { "token": "USDT", "amount_pct_of_debt": 1.0 },
          "expected_outcome": "清空 AAVE 借款"
        },
        {
          "step": 3,
          "action": "withdraw",
          "protocol": "aave_v3",
          "position_id": "pos_001",
          "params": { "token": "wstETH", "amount_pct_of_supplied": 1.0 },
          "expected_outcome": "撤回全部 wstETH"
        },
        {
          "step": 4,
          "action": "swap",
          "protocol": "uniswap_v3",
          "params": { "from_token": "wstETH", "to_token": "USDC", "amount_pct_of_balance": 1.0, "max_slippage_bps": 100 },
          "expected_outcome": "wstETH 全部换为 USDC"
        }
      ]
    }
  ]
}
```

---

## Section 7: Step 参数的 action-specific 规范

`StrategyStep.params` 是 `Record<string, string | number | boolean>`，对 LLM 友好（不强 discriminated union）。但执行层必须知道每个 action 的合法 key。

下表是**执行层契约**——LLM 应当照此输出，否则执行层会拒绝并要求重新规划。

### `swap`
| key | 类型 | 必填 | 说明 |
|---|---|---|---|
| `from_token` | TokenSymbol | ✓ | |
| `to_token` | TokenSymbol | ✓ | |
| `amount_pct_of_balance` | number (0-1) | ✓ | from_token 当前余额的比例 |
| `max_slippage_bps` | number | ✓ | 滑点上限（万分位，50 = 0.5%） |

### `remove_liquidity`
| key | 类型 | 必填 | 说明 |
|---|---|---|---|
| `amount_pct` | number (0-1) | ✓ | LP 持仓的比例 |
| `prefer_token` | TokenSymbol | ✗ | 偏好提取的代币（Curve 单边撤出时用） |
| `min_received_pct_of_quote` | number (0-1) | ✓ | 滑点保护，建议 ≥ 0.95 |

### `withdraw`
| key | 类型 | 必填 | 说明 |
|---|---|---|---|
| `token` | TokenSymbol | ✓ | |
| `amount_pct_of_supplied` | number (0-1) | ✓ | 当前 supply 量的比例 |

### `repay`
| key | 类型 | 必填 | 说明 |
|---|---|---|---|
| `token` | TokenSymbol | ✓ | |
| `amount_pct_of_debt` | number (0-1) | ✓ | 当前借款的比例 |

这些约束会以**自然语言**形式写入 `docs/prompts/strategy-planner.md` 的 system prompt，让 LLM 按规生成。

---

## Section 8: DB 持久化

SQLite 表（schema 在 `lib/db/migrations/`）：

```sql
-- 策略矩阵缓存
CREATE TABLE strategy_cache (
  wallet TEXT NOT NULL,
  event_id TEXT NOT NULL,
  matrix_entry_json TEXT NOT NULL,    -- StrategyMatrixEntry 的 JSON
  generated_at INTEGER NOT NULL,       -- unix 秒
  PRIMARY KEY (wallet, event_id)
);

-- 钱包仓位缓存
CREATE TABLE positions_cache (
  wallet TEXT PRIMARY KEY,
  positions_json TEXT NOT NULL,        -- WalletPositions 的 JSON
  fetched_at INTEGER NOT NULL
);

-- 执行历史（用户签名上链的交易）
CREATE TABLE execution_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  wallet TEXT NOT NULL,
  event_id TEXT NOT NULL,
  strategy_rank INTEGER NOT NULL,
  steps_json TEXT NOT NULL,           -- 执行的 steps
  tx_hashes_json TEXT NOT NULL,       -- 各 step 对应的 tx hash
  status TEXT NOT NULL,               -- 'pending' / 'success' / 'failed'
  executed_at INTEGER NOT NULL
);
```

### 读写约定
- 读出 JSON 字段后**必须** `Schema.parse()` 校验
- 写入前**必须**先用 schema 校验对象，避免脏数据进 DB
- 时间戳全部 unix 秒

---

## Section 9: 校验工具函数

`lib/types/index.ts` 中提供统一 helper：

```typescript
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

// LLM 输出专用：失败时返回 { ok:false, errors } 而非抛错，把具体字段错误反馈给模型重试
export function parseLlmOutput<T extends z.ZodTypeAny>(
  schema: T,
  data: unknown
): { ok: true; data: z.infer<T> } | { ok: false; errors: string[] } {
  const result = schema.safeParse(data);
  if (!result.success) {
    return {
      ok: false,
      errors: result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`),
    };
  }
  return { ok: true, data: result.data };
}
```

---

## 维护规则

1. **修改本文档须征求确认**（高风险动作，见 CLAUDE.md）
2. 新增字段：先在 zod schema 加，再补示例 JSON，最后更新 Section 7 的参数表（如适用）
3. 删除字段：禁止直接删，先废弃（注释 `// DEPRECATED`），下个迭代清理
4. Schema 变更必须同步：
   - `docs/prompts/strategy-planner.md`（如果是 LLM 输出 schema）
   - `lib/db/migrations/`（如果影响 DB JSON 结构）
   - 现有缓存数据可能需要 invalidate（运行 `pnpm db:reset`）

---

## 当前版本

**v0.2** — 2026-06-02 文档回灌。锁定到 5 个 RiskEvent + **4 个 StrategyAction**（删 supply/borrow，D-003）+ 3 种 Position type。`StrategySchema.steps` 放宽到 `min(0)`（D-009）；rank-1 示例 swap 目标修正为 USDT（D-004）；`chain_id` 改为 7357（D-011，见下）。
> Schema 已变更：若本地已 `db:init` 过，需运行 `pnpm db:reset` 失效旧缓存（data/ 不入库，fresh clone 时先 `pnpm db:init`）。

**v0.1** — Day 0 初稿。锁定到 5 个 RiskEvent + 6 个 StrategyAction + 3 种 Position type。
