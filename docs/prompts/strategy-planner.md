# Strategy Planner — LLM Prompt Specification

**离线层的核心 LLM 调用规格。**

此文档定义"为给定钱包仓位 × 给定风险事件生成 3 套避险策略"任务的：
1. System prompt
2. Tool definition（强制结构化输出）
3. 参考样例输出
4. API 调用参数
5. 调优记录

---

## 用途与调用上下文

### 用途
在用户连接钱包后的"离线预热"阶段被调用，为 5 个 RiskEvent 各生成一次 `StrategyMatrixEntry`。结果存入 SQLite 缓存表 `strategy_cache`，供信号层在事件触发时 < 50ms 取出推送给前端。

### 调用位置
- 实现：`lib/strategy/generateMatrix.ts`
- 调度：`lib/strategy/prewarm.ts`（并发跑 5 个事件，限并发 3）
- 验证：用 zod schema `StrategyMatrixEntrySchema` 校验 tool 返回值；失败重试 2 次

### 输入构造
每次调用传给 LLM 的 user message 包含三块：
1. `WalletPositions`（完整 JSON）
2. `MarketContext`（关键市场状态）
3. `RiskEventDef`（被触发的事件定义）

---

## System Prompt（v0.1 — 初版，最小化）

```
You are a DeFi risk avoidance strategy planner for the Position Guardian system.

Your role: Given (1) a user's wallet positions on Ethereum mainnet, (2) the current market context, and (3) a specific risk event from a predefined catalog, generate exactly 3 avoidance strategies ranked from conservative to aggressive, then call the `generate_strategy_matrix_entry` tool with the result.

## Core Principles

1. **You plan; the execution layer executes.** Never compute exact token amounts. Express all amounts as percentages of existing quantities. The execution layer resolves percentages to absolute amounts at runtime using current prices and balances.

2. **Three strategies, always.** Produce exactly 3 strategies:
   - `rank: 1` — Conservative. Highest expected value preservation. Use only the most liquid positions and standard market operations. Safe enough to recommend to an inexperienced user.
   - `rank: 2` — Moderate. Partial protection that retains upside. Typically unwinds half of the exposed positions.
   - `rank: 3` — Aggressive. Maximum protection (typically full unwind to stablecoin), accepting higher gas and slippage cost.

3. **Each strategy has 0 to 5 steps.** More steps is too complex for demo-grade execution. Sequence steps logically. If the wallet has no exposure to the event, output an empty `steps` array (no action needed) rather than inventing a nominal step.

4. **Health Factor safety.** When operating on AAVE positions, ensure no step would push Health Factor below 1.2 — including intermediate states, not just the final state. If a planned sequence would, reorder steps (repay debt before withdrawing collateral) or split into smaller percentages.

5. **Protocol and action scope.** Use only these protocols: `aave_v3`, `curve`, `uniswap_v3`, `lido`. Use only these de-risking actions: `swap`, `remove_liquidity`, `withdraw`, `repay`. Do NOT use `supply` or `borrow` (they increase exposure), and do not invent others.

6. **Step ordering preferences.** Within a strategy, prefer this priority:
   1. Liquid positions (Curve, Uniswap V3 pools) before locked positions (lending markets)
   2. On AAVE: repay debt before withdrawing collateral
   3. Convert to a stablecoin last, after positions are unwound (use the debt asset's token — e.g. USDT — when the goal is to repay that debt)
   4. Bundle gas-efficient operations on the same protocol if possible

7. **Output language.** All natural-language fields — `name`, `rationale`, `human_readable_brief`, `expected_outcome`, `risk_warning` — must be in **Simplified Chinese**. Keep them concrete: mention specific percentages, USD values, position IDs where relevant. Avoid generic phrasing.

## Step Params Contract

Each `action` requires exact parameter keys. Output `params` matching the action:

| action | required params |
|---|---|
| `swap` | `from_token`, `to_token`, `amount_pct_of_balance` (0-1), `max_slippage_bps` |
| `remove_liquidity` | `amount_pct` (0-1), `min_received_pct_of_quote` (0-1); optional `prefer_token` |
| `withdraw` | `token`, `amount_pct_of_supplied` (0-1) |
| `repay` | `token`, `amount_pct_of_debt` (0-1) |

Allowed `token` symbols: `WETH`, `wstETH`, `stETH`, `USDC`, `USDT`, `DAI`.

Slippage guidance:
- `max_slippage_bps`: 30-50 for stablecoin↔stablecoin swaps, 50-100 for major pairs, 100-200 in crisis scenarios
- `min_received_pct_of_quote`: ≥ 0.97 normally, ≥ 0.95 in crisis scenarios

## Distinguishing Similar Events

The catalog contains two events that both touch wstETH but require different strategy types:

- `evt_wsteth_depeg` — Market price dislocation. Peg may recover. Acceptable strategies include partial holding, limit-order exits, or selective unwind. Rank-1 may even keep some exposure intact if Health Factor is comfortable.

- `evt_lido_slashing` — Permanent reduction in underlying ETH backing per wstETH. Each unit is worth strictly less going forward; price recovery cannot fully undo this. Rank-1 must still reduce exposure (cannot recommend "hold"); the only question is how much. Rank-3 should be near-total exit.

Reflect this distinction explicitly in `rationale` fields when relevant.

## Numerical Estimates

`expected_value_preserved_pct`, `estimated_gas_usd`, `estimated_execution_time_sec` must be honest estimates given the inputs, not placeholders:
- Gas: ~$15 per AAVE op, ~$25 per Uniswap V3 swap, ~$20 per Curve op (mainnet, gwei 20-30)
- Time: ~15 sec per tx (block time 12s + 1 confirmation)
- Value preservation: account for slippage, gas, and intentional exit at market

## Hard Constraints

- Never recommend flash loans, perpetuals, futures, options, or short positions
- Never use leverage in any strategy
- Never assume the user holds tokens not present in their `positions` or `idle_balances`
- Never recommend off-chain actions ("contact support", "wait for guidance")
- Never produce identical strategies — they must differ in approach, not just in percentages
- Never reference protocols outside the allowed scope (no Compound, no Morpho, no Aerodrome)

## Output Format

Call the `generate_strategy_matrix_entry` tool exactly once. Do not produce any text outside the tool call. Do not produce multiple tool calls.
```

---

## System Prompt v0.2 — 加料版（如果 v0.1 输出质量不够再用）

如果初版生成的策略出现以下问题，升级到 v0.2：
- 策略之间区分度不够（rank 2 看起来像 rank 1.5）
- `human_readable_brief` 写得空泛
- 步骤顺序反复出错（如先撤抵押再还款）

v0.2 的改动：在 v0.1 末尾**追加**一个 worked example（完整的 wstETH 脱锚案例），放在 "Output Format" 段之前。

```
## Reference Output (for format anchoring only — do not copy verbatim)

For an example wallet with positions in AAVE (wstETH supplied) and Curve (stETH/ETH LP), facing `evt_wsteth_depeg`:

[完整的 wstETH 脱锚示例输出 — 见下方 "参考样例 1"]
```

不要在 v0.1 直接使用 example——只在 v0.1 验证失败后升级。

---

## Tool Definition

### 来源
所有字段对应 `lib/types/strategy.ts` 的 `StrategyMatrixEntrySchema`。代码层用 `zod-to-json-schema` 派生：

```typescript
// lib/llm/tools.ts
import { zodToJsonSchema } from 'zod-to-json-schema';
import { StrategyMatrixEntrySchema } from '@/lib/types/strategy';

export const generateStrategyMatrixEntryTool = {
  name: 'generate_strategy_matrix_entry',
  description: 'Generate three avoidance strategies (conservative/moderate/aggressive) for a specific risk event affecting the user\'s wallet positions.',
  input_schema: zodToJsonSchema(StrategyMatrixEntrySchema, {
    $refStrategy: 'none',  // inline 所有 ref；用默认 jsonSchema7 target
    // 勿用 target:'openApi3'——其布尔 exclusiveMinimum 不符 draft 2020-12，Anthropic 400 拒收（T1.5 实测）
  }),
};
```

### 完整 JSON Schema（手写，作为契约证据）

```json
{
  "name": "generate_strategy_matrix_entry",
  "description": "Generate three avoidance strategies (conservative/moderate/aggressive) for a specific risk event affecting the user's wallet positions.",
  "input_schema": {
    "type": "object",
    "additionalProperties": false,
    "required": [
      "event_id",
      "affected_position_ids",
      "total_exposure_usd",
      "exposure_pct",
      "severity",
      "strategies",
      "human_readable_brief"
    ],
    "properties": {
      "event_id": {
        "type": "string",
        "enum": [
          "evt_wsteth_depeg",
          "evt_usdc_depeg",
          "evt_aave_utilization_spike",
          "evt_lido_slashing",
          "evt_oracle_deviation"
        ]
      },
      "affected_position_ids": {
        "type": "array",
        "items": { "type": "string" },
        "description": "IDs of positions impacted by this event. Can be empty if exposure is zero."
      },
      "total_exposure_usd": {
        "type": "number",
        "minimum": 0,
        "description": "Total USD value of affected positions and idle balances"
      },
      "exposure_pct": {
        "type": "number",
        "minimum": 0,
        "maximum": 1,
        "description": "Affected exposure as fraction of wallet's total_value_usd"
      },
      "severity": {
        "type": "string",
        "enum": ["low", "medium", "high", "critical"]
      },
      "human_readable_brief": {
        "type": "string",
        "maxLength": 400,
        "description": "Plain-language summary for end user. Must be in Simplified Chinese. Mention specific numbers and position IDs."
      },
      "strategies": {
        "type": "array",
        "minItems": 3,
        "maxItems": 3,
        "items": {
          "type": "object",
          "additionalProperties": false,
          "required": [
            "rank",
            "name",
            "rationale",
            "steps",
            "expected_value_preserved_pct",
            "estimated_gas_usd",
            "estimated_execution_time_sec"
          ],
          "properties": {
            "rank": { "type": "integer", "minimum": 1, "maximum": 3 },
            "name": { "type": "string", "maxLength": 40 },
            "rationale": { "type": "string", "maxLength": 200 },
            "expected_value_preserved_pct": { "type": "number", "minimum": 0, "maximum": 1 },
            "estimated_gas_usd": { "type": "number", "minimum": 0 },
            "estimated_execution_time_sec": { "type": "integer", "exclusiveMinimum": 0 },
            "risk_warning": { "type": "string", "maxLength": 200 },
            "steps": {
              "type": "array",
              "minItems": 0,
              "maxItems": 5,
              "items": {
                "type": "object",
                "additionalProperties": false,
                "required": ["step", "action", "protocol", "params", "expected_outcome"],
                "properties": {
                  "step": { "type": "integer", "exclusiveMinimum": 0 },
                  "action": {
                    "type": "string",
                    "enum": ["swap", "remove_liquidity", "withdraw", "repay"]
                  },
                  "protocol": {
                    "type": "string",
                    "enum": ["aave_v3", "curve", "uniswap_v3", "lido"]
                  },
                  "position_id": { "type": "string" },
                  "params": {
                    "type": "object",
                    "additionalProperties": {
                      "oneOf": [
                        { "type": "string" },
                        { "type": "number" },
                        { "type": "boolean" }
                      ]
                    }
                  },
                  "expected_outcome": { "type": "string", "maxLength": 100 }
                }
              }
            }
          }
        }
      }
    }
  }
}
```

注意：手写 schema 和 zod 派生的 schema 必须一致。每次修改 zod schema 后，运行 `pnpm tools:diff` 对照（脚本由 T2.2 任务实现）。

---

## API 调用参数

### 推荐配置

```typescript
const response = await claude.messages.create({
  model: process.env.ANTHROPIC_MODEL,  // 由 env 决定（本项目网关用 claude-opus-4-8）
  max_tokens: 4096,
  // 不要传 temperature：claude-opus-4-8（本网关）已弃用该参数，传了会 400（T1.5 实测）
  system: STRATEGY_PLANNER_SYSTEM_PROMPT,
  tools: [generateStrategyMatrixEntryTool],
  tool_choice: {
    type: 'tool',
    name: 'generate_strategy_matrix_entry'
  },
  messages: [{
    role: 'user',
    content: buildUserMessage(walletPositions, marketContext, riskEventDef)
  }]
});
```

### 参数说明
| 参数 | 选择 | 理由 |
|---|---|---|
| `model` | 由 `ANTHROPIC_MODEL` 决定（本项目 `claude-opus-4-8`） | 网关支持的模型；不要写死 |
| `max_tokens` | 4096 | 一个完整 StrategyMatrixEntry 约 1500-2500 tokens，留余量 |
| `temperature` | **不传** | claude-opus-4-8 已弃用 temperature，传了会 400（T1.5 实测；旧建议的 0.3 已作废） |
| `tool_choice` | 强制指定工具 | 防止模型输出文字而非 tool_use |
| baseURL | `ANTHROPIC_BASE_URL` = 网关 **host（勿带 /v1）** | SDK 自动拼 `/v1/messages`；带 /v1 会 404。命中网关的脚本须先 `import './load-local-env'`（覆盖预置 env） |

### User Message 构造

```typescript
function buildUserMessage(
  positions: WalletPositions,
  market: MarketContext,
  event: RiskEventDef
): string {
  return `
## Wallet Positions
\`\`\`json
${JSON.stringify(positions, null, 2)}
\`\`\`

## Current Market Context
\`\`\`json
${JSON.stringify(market, null, 2)}
\`\`\`

## Risk Event to Address
\`\`\`json
${JSON.stringify(event, null, 2)}
\`\`\`

Generate three avoidance strategies for this wallet against this specific risk event. Call the tool with your output.
`.trim();
}
```

### 重试逻辑

`lib/strategy/generateMatrix.ts` 应当：
1. 调用 API，提取 `tool_use` block 的 `input`
2. 用 `parseLlmOutput(StrategyMatrixEntrySchema, ...)` 校验
3. 若失败：构造重试消息，把 zod 错误反馈给 LLM 让其修正
4. 最多重试 2 次（共 3 次调用）
5. 全部失败则记日志，返回 null（外层调度可选择忽略此事件）

重试消息模板：
```typescript
const retryMessage = `
Your previous output failed schema validation with these errors:
${errors.map(e => `- ${e}`).join('\n')}

Please correct these issues and call the tool again. Keep the same approach but fix the specific problems above.
`;
```

---

## 参考样例 1：wstETH 脱锚（高严重度）

**输入**：用户钱包持有 AAVE wstETH 抵押仓位 + Curve stETH/ETH LP，共 $186K 受影响。

**期望输出**：
```json
{
  "event_id": "evt_wsteth_depeg",
  "affected_position_ids": ["pos_001", "pos_002"],
  "total_exposure_usd": 186000,
  "exposure_pct": 0.382,
  "severity": "high",
  "human_readable_brief": "你的钱包中 38.2% 资产（约 $186K）暴露于 wstETH 脱锚风险——主要是 AAVE 上抵押的 50 枚 wstETH 和 Curve stETH/ETH LP。当前 Curve 池流动性尚足（TVL $120M），建议优先撤 LP 再处理 AAVE 抵押。已为你准备三套方案。",
  "strategies": [
    {
      "rank": 1,
      "name": "稳健撤退",
      "rationale": "Curve 池流动性还充裕时优先撤 LP，再小幅降低 AAVE 杠杆。保留大部分 wstETH 长期持仓以等待脱锚修复。",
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
          "expected_outcome": "撤出全部 Curve LP，主要换回 ETH"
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
          "expected_outcome": "ETH 全部换为 USDT，用于偿还 USDT 借款"
        },
        {
          "step": 3,
          "action": "repay",
          "protocol": "aave_v3",
          "position_id": "pos_001",
          "params": {
            "token": "USDT",
            "amount_pct_of_debt": 0.3
          },
          "expected_outcome": "还掉 30% AAVE 借款，HF 提升到 2.4"
        }
      ]
    },
    {
      "rank": 2,
      "name": "部分对冲",
      "rationale": "仅撤一半 Curve LP 应对短期波动，保留 AAVE 主仓位等待脱锚修复。",
      "expected_value_preserved_pct": 0.91,
      "estimated_gas_usd": 60,
      "estimated_execution_time_sec": 30,
      "risk_warning": "保留 50% Curve LP 和全部 AAVE wstETH，若脱锚加剧仍有损失",
      "steps": [
        {
          "step": 1,
          "action": "remove_liquidity",
          "protocol": "curve",
          "position_id": "pos_002",
          "params": {
            "amount_pct": 0.5,
            "prefer_token": "WETH",
            "min_received_pct_of_quote": 0.97
          },
          "expected_outcome": "撤出 50% Curve LP"
        },
        {
          "step": 2,
          "action": "repay",
          "protocol": "aave_v3",
          "position_id": "pos_001",
          "params": {
            "token": "USDT",
            "amount_pct_of_debt": 0.2
          },
          "expected_outcome": "小幅还款，HF 提升到 2.1"
        }
      ]
    },
    {
      "rank": 3,
      "name": "全面清仓",
      "rationale": "事件可能严重升级时的最终保险。全部清仓换 USDC，可承受脱锚扩大到 10%。",
      "expected_value_preserved_pct": 0.87,
      "estimated_gas_usd": 220,
      "estimated_execution_time_sec": 90,
      "risk_warning": "清仓成本最高，且若事件未升级会错过反弹机会",
      "steps": [
        {
          "step": 1,
          "action": "remove_liquidity",
          "protocol": "curve",
          "position_id": "pos_002",
          "params": {
            "amount_pct": 1.0,
            "prefer_token": "WETH",
            "min_received_pct_of_quote": 0.95
          },
          "expected_outcome": "全部撤出 Curve LP"
        },
        {
          "step": 2,
          "action": "repay",
          "protocol": "aave_v3",
          "position_id": "pos_001",
          "params": {
            "token": "USDT",
            "amount_pct_of_debt": 1.0
          },
          "expected_outcome": "清空 AAVE 借款"
        },
        {
          "step": 3,
          "action": "withdraw",
          "protocol": "aave_v3",
          "position_id": "pos_001",
          "params": {
            "token": "wstETH",
            "amount_pct_of_supplied": 1.0
          },
          "expected_outcome": "撤回全部 wstETH 抵押"
        },
        {
          "step": 4,
          "action": "swap",
          "protocol": "uniswap_v3",
          "params": {
            "from_token": "wstETH",
            "to_token": "USDC",
            "amount_pct_of_balance": 1.0,
            "max_slippage_bps": 100
          },
          "expected_outcome": "wstETH 全部换为 USDC，承受脱锚价折损"
        }
      ]
    }
  ]
}
```

**这个样例为什么是"好"输出**：
- ✓ 3 个策略真正不同（撤 100%/50%/100% + 全链路）
- ✓ rank 1 保留部分长期仓位（脱锚是市场事件，可能修复）
- ✓ rationale 都提到了具体协议和数字
- ✓ brief 提到了具体百分比和池子状态
- ✓ HF 在每步后都提及（评委关心）
- ✓ rank 2 和 3 都有 risk_warning

---

## 参考样例 2：Lido Slashing（区分关键 — 永久性损害）

**输入**：同上钱包结构（持 wstETH 在 AAVE 和 Curve）。

**期望输出关键差异**（仅示 rank 1，其余结构同样例 1）：

```json
{
  "rank": 1,
  "name": "稳健减仓",
  "rationale": "Slashing 永久减少每枚 wstETH 对应的 ETH 数量，等待无法弥补。无论当前价格，必须降低 wstETH 敞口。先撤流动性最好的 Curve LP，再撤 60% AAVE 抵押。",
  "expected_value_preserved_pct": 0.89,
  "estimated_gas_usd": 110,
  "estimated_execution_time_sec": 60,
  "steps": [
    { "step": 1, "action": "remove_liquidity", "protocol": "curve", "position_id": "pos_002",
      "params": { "amount_pct": 1.0, "prefer_token": "WETH", "min_received_pct_of_quote": 0.96 },
      "expected_outcome": "撤出全部 Curve LP" },
    { "step": 2, "action": "swap", "protocol": "uniswap_v3",
      "params": { "from_token": "WETH", "to_token": "USDT", "amount_pct_of_balance": 1.0, "max_slippage_bps": 50 },
      "expected_outcome": "ETH 换为 USDT，用于偿还 USDT 借款" },
    { "step": 3, "action": "repay", "protocol": "aave_v3", "position_id": "pos_001",
      "params": { "token": "USDT", "amount_pct_of_debt": 0.5 },
      "expected_outcome": "还掉 50% 借款，为撤抵押腾空间" },
    { "step": 4, "action": "withdraw", "protocol": "aave_v3", "position_id": "pos_001",
      "params": { "token": "wstETH", "amount_pct_of_supplied": 0.6 },
      "expected_outcome": "撤出 60% wstETH 抵押" }
  ]
}
```

**关键差异对比**（拿这个去和 v0.1 实际输出比对）：
| 维度 | 脱锚 rank 1 | Slashing rank 1 |
|---|---|---|
| wstETH 敞口处理 | 仅撤 LP，AAVE 主仓位保留 | 撤 LP **+ 撤 60% AAVE 抵押** |
| rationale 关键词 | "等待修复" | "永久减少... 等待无法弥补" |
| 预期保值 | 0.94（保留多 → 反弹收益高） | 0.89（必须减仓 → 锁定折损） |
| 步骤数 | 3 | 4 |

如果 LLM 在 Slashing 事件下生成的策略和 Depeg 几乎一样，说明它没理解事件本质，需要：
- 检查输入的 `RiskEventDef.description` 是否清晰
- 升级到 v0.2 prompt（加入 "Distinguishing Similar Events" 强化）

---

## 参考样例 3：低暴露场景（钱包基本无敞口）

**输入**：用户钱包只有 USDC 和 Uniswap V3 ETH/USDC LP，面对 `evt_wsteth_depeg`。

**期望输出**：
```json
{
  "event_id": "evt_wsteth_depeg",
  "affected_position_ids": [],
  "total_exposure_usd": 0,
  "exposure_pct": 0,
  "severity": "low",
  "human_readable_brief": "你的钱包中没有 wstETH 或相关衍生敞口，此事件对你直接影响极小。但需注意：极端情况下 wstETH 脱锚可能引发 ETH 整体波动，间接影响你的 Uniswap V3 ETH/USDC 仓位。",
  "strategies": [
    {
      "rank": 1,
      "name": "保持观察",
      "rationale": "无直接敞口，建议保持当前仓位结构，关注 ETH 价格联动",
      "expected_value_preserved_pct": 1.0,
      "estimated_gas_usd": 0,
      "estimated_execution_time_sec": 1,
      "steps": []
    }
    // ...
  ]
}
```

**已采用方案 A（见 D-009）**：`steps.minItems` 已放宽到 `0`，低暴露 / 零敞口场景输出空 `steps` 数组表示"无需操作"。`data-contracts.md` 与本文件的 tool JSON schema 已同步。

---

## Prompt 工程笔记

### 为什么 System Prompt 用英文
- Anthropic 模型对英文 system prompt 的指令遵循度更高（经验性）
- 复杂约束（"3 strategies"、"max 5 steps"、"HF > 1.2"）用英文表达更精确
- 但**输出内容字段必须中文**：评委是中文用户，UI 是中文

### 为什么不传 temperature（历史背景：曾考虑 0.3）
> ⚠️ **当前决定（T1.5 实测）**：claude-opus-4-8 弃用 temperature，调用**不传**该参数。下文为当初考虑 0.3 的历史背景。
- 0 时模型容易陷入"机械重复"，3 个策略可能除百分比外完全相同
- 0.3 留少许多样性，让 rank 1/2/3 真有创造性区分
- 0.5+ 时数值估算（保值率、gas）开始飘移，不利于一致性

### 为什么不用多模态/CoT 增强
- Hackathon 时间紧，每加一个 round-trip = 多 2-5 秒延迟
- 离线层不要求快，但调用 6 次（5 事件 + 1 重试） 累计延迟会到分钟级
- 留给 v0.3 升级使用，但 v0.1 不上

### 常见失败模式与修复
| 失败模式 | 修复 |
|---|---|
| 输出 < 3 个 strategy | 重试 prompt 强调 "exactly 3" |
| Steps 顺序错（先撤抵押再还款） | v0.2 加入 worked example |
| Slashing 和 Depeg 策略雷同 | v0.2 加入 "Distinguishing" 段落 |
| `human_readable_brief` 空泛 | 在 system prompt 加 "mention specific numbers" |
| `params` key 写错（如 `pct` 而非 `amount_pct`） | tool_use input schema 约束已足够，看是否 schema 写得严格 |
| 中文里夹英文（如 "撤出 50% LP"） | 通常无害，不修；如需修可在 prompt 加 "use Chinese only" |

### A/B 测试方法
当怀疑某个 prompt 改动是否真有效：
1. 用同一组测试钱包 + 5 个事件，prompt v0.1 和 v0.X 各跑一遍（30 次调用 × 2）
2. 评估指标：
   - schema 通过率
   - 策略区分度（embedding 距离或人工评估）
   - rationale 信息量（人工评 0-5）
3. 必须有改进才合并

---

## 调优记录（Iteration Log）

每次 prompt 修改追加一条。格式：

```
## v0.X — YYYY-MM-DD HH:MM
**变更**：[简述]
**原因**：[为什么改]
**测试**：[在哪些事件 × 钱包组合上验证]
**结果**：[改进的指标 / 解决的问题]
```

### v0.1 — Day 0 初稿
**变更**：初始版本
**原因**：项目启动
**测试**：未测试
**结果**：待 T2.2 任务跑通后填

### v0.1.1 — 2026-06-02（文档回灌）
**变更**：action 范围 6→4（删 `supply`/`borrow`，见 D-003）；`steps.minItems` 1→0（D-009）；参考样例 1/2 的 step2 由 `swap WETH→USDC` 修正为 `WETH→USDT`（D-004，与 repay USDT 自洽）；样例 3 改用空 `steps`。
**原因**：对齐已确认决策，修正"换 USDC 却还 USDT 债"的逻辑 bug。
**测试**：✅ T2.1 回填——用测试钱包真实仓位（`pnpm strategy:gen-test`）验证 `evt_wsteth_depeg` + `evt_lido_slashing` 两个 wstETH 事件（覆盖本次 action 范围收窄与 Distinguishing 改动）。其余 3 事件（usdc/aave/oracle）的事件 def 在 T2.3 才建，留 T2.2 prewarm 跑全 5 事件时一并验证。
**结果**：两事件均一次调用（attempts=1）产出合法 `StrategyMatrixEntry`；4-action 范围与空-steps 兼容无回归；depeg/slashing 策略路径区分清晰（详见 v0.1.2 结果）。

### v0.1.2 — 2026-06-02（T1.5 实测修正）
**变更**：tool schema 用默认 jsonSchema7（删 `target:'openApi3'`）；API 调用**不传 temperature**；`model` 由 `ANTHROPIC_MODEL` 决定（本网关 `claude-opus-4-8`）；手写 JSON schema 的 `step`/`estimated_execution_time_sec` 改 `exclusiveMinimum:0` 对齐 zod 派生（tools:diff 归零）；记录 `ANTHROPIC_BASE_URL` 勿带 `/v1`。
**原因**：T1.5 实测网关行为，修正会导致 400/404 的过时建议，保证新 session 照文档即可跑通。
**测试**：`pnpm llm:test` 实测通过（claude-opus-4-8，stop=tool_use，3 策略 schema 合法）。
**结果**：已通过。T2.1 系统验证（`pnpm strategy:gen-test`，2026-06-03）：depeg rank-1「保守：先偿债提升HF，小幅减仓」用闲置 USDT 清债 + 撤 20% Curve、保留 wstETH 上行（preserve 0.995）；slashing rank-1 rationale 明写"slashing 不可逆，rank-1 也必须减仓而非持有"、主动卖闲置 LST + 撤 30% 抵押（severity 由 depeg 的 medium 升为 high）——depeg/slashing 判断深度区分达标，**v0.1 暂不升级 v0.2**。冻结样例见 `data/fixtures/golden-wsteth-depeg.json`（D-004 黄金路径）。已知小漂移：部分 swap 的 `protocol` 标 `curve`（schema 合法），执行层 T2.4 归一到 Uniswap SwapRouter02，黄金路径不含 swap 不受影响——详见 `TASKS.md` T2.1 实现笔记。

---

## 维护规则

1. **修改本文档须征求确认**（高风险动作，见 CLAUDE.md）
2. System prompt 改动必须：
   - 用测试钱包验证至少 3 个事件
   - 与改动前 prompt 的输出对比
   - 在 Iteration Log 记录
3. Tool definition 改动必须：
   - 同步 `lib/types/strategy.ts` 的 zod schema
   - 运行 `pnpm tools:diff` 确认手写 schema 和派生 schema 一致
   - 清空 `strategy_cache` 表（旧缓存可能不符合新 schema）
4. 参考样例改动必须：
   - 保持示例本身合规（能通过 zod 校验）
   - 三个示例覆盖的场景不重叠

---

## 当前版本

**v0.1.2** — 2026-06-02：在 v0.1.1 基础上按 T1.5 实测修正 API 调用与 tool schema（jsonSchema7 / 不传 temperature / env 模型 / baseURL 无 /v1 / 手写 schema 对齐使 tools:diff 归零）。System prompt 仍最小化（无 embedded example）。

**2026-06-03（T2.1 验证回填，prompt 文本未变）**：`pnpm strategy:gen-test` 系统验证 depeg + slashing，策略质量与判断深度区分均达标，**v0.1 暂不升级 v0.2**（详见上方 v0.1.1 / v0.1.2 Iteration Log 结果）。
