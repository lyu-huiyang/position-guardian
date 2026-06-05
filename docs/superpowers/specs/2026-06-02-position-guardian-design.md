# Position Guardian — 整体设计 Spec

**状态**：已与用户确认（2026-06-02）
**用途**：作为后续修改 `CLAUDE.md` / `TASKS.md` / `data-contracts.md` / `strategy-planner.md` / `AGENTS.md` 及新建 `risk-events.md` / `decisions.md` 的权威依据。
**前置**：本文档不改变项目内核，只把已确认的实现级决策固化。内核见 `CLAUDE.md` 项目定位章节。

---

## 1. 项目内核（已确认）

把传统风控的"预案（playbook）"搬到 DeFi 链上，由 AI Agent 个性化生成、并一键执行。

核心论点：
1. 真正痛点不在"发现风险"，在"来不及反应"——危机窗口可能只有几分钟。
2. 价值在"提前备好的响应"：平时就为 `仓位 × 风险事件` 预生成预案，事件触发时用户面对的是一个"已经想清楚的选择题"，点一下执行完毕。
3. 这是 "AI Agent × Blockchain" 命题最干净的答案：**LLM 判断（脑）/ 代码精确执行（手，不让 LLM 碰金额）/ 链上真实交易证明 agency（证据）** 三者解耦。
4. 护城河叙事：个性化（针对真实仓位）+ 判断深度（`depeg` 可等修复 vs `slashing` 永久折损，同资产不同预案）。

---

## 2. 范围

### 范围内
- 单测试钱包、Ethereum 主网（fork mainnet）、Tenderly Virtual Testnet。**注：chain id 后改为自定义 7357（D-011 supersede 原 chain id 1）；本 spec 为冻结存档，以 decisions.md 为准。**
- 5 个 RiskEvent 定义；演示聚焦 3 个（见 §6）。
- 4 个避险 action 的真实链上执行（见 §5）。

### 范围外（沿用 CLAUDE.md，不主动加）
多链 / 跨链桥 / 实时数据流 / 用户认证 / 生产级错误分级 / 自动代签。

---

## 3. 架构：6 个单元 + 展示层

```
单元1 仓位读取 ──┐
  viem 直读 Tenderly RPC（AAVE/Curve/UniV3），不依赖 DeBank
单元2 市场快照 ──┤→  单元3 离线规划 ──→ SQLite strategy_cache
  预录 market-snapshot.json    真调 Claude，5 事件全生成
                              黄金路径 entry 验证后冻结为 fixture
                                     │ （赛前烤好，demo 零 LLM）
        ┌────────────────────────────┘
        ↓
单元4 信号触发：按钮 → 查缓存 <50ms → 前端进"响应模式"
        ↓
单元5 策略落地：pct→绝对值→构造 4 类 action 的 calldata→Tenderly bundle 模拟(非阻塞)
        ↓
单元6 签名上链：MetaMask 逐笔签(仅 3 笔动作，approve 已在 setup 预授权)→tx hash→explorer
```

展示层：仪表盘 / 触发面板 / 3 张策略卡 / React Flow 拓扑 / AI 推理面板。

每个单元的边界（输入→输出）：

| # | 单元 | 输入 → 输出 |
|---|---|---|
| 1 | 仓位读取 | `wallet` → `WalletPositions` |
| 2 | 市场快照 | (预录) → `MarketContext` |
| 3 | 离线规划 | 上二者 + `RiskEventDef` → `StrategyMatrixEntry`（缓存） |
| 4 | 信号触发 | `event_id + wallet` → 缓存的 entry |
| 5 | 策略落地 | `Strategy` → `TransactionRequest[]` + 模拟结果 |
| 6 | 签名上链 | `txs` → tx hashes + explorer |

---

## 4. 确认决策记录（将固化为 decisions.md 的 D-001…D-008）

### D-001 黄金路径 = `evt_wsteth_depeg` → rank-1 真实上链
理由：rank-1 同时触及 Curve（撤 LP）+ Uniswap（swap）+ AAVE（repay），多协议故事最丰满；与 `evt_lido_slashing` 配对直接秀判断深度。
全程纪律：先把这一条打到 10/10 稳定，其它事件/策略都是围绕它的"广度"，时间不够随时可砍。

### D-002 仓位数据用 viem 直读 Tenderly RPC（弃用 DeBank）
理由：仓位状态只存在于私有 Tenderly fork，DeBank 索引真实主网、几乎必然看不到 vnet 状态（会返回空）。
实现：分别读 AAVE（`getUserAccountData` + 各 reserve）、Curve（LP 余额 + 池组成）、Uniswap V3（NFT position via NonfungiblePositionManager）。
副益：符合"演示路径无外部服务硬依赖"纪律。
替代方案：DeBank（失效风险）；混合写死结构+读实时数字（更省但通用性叙事弱）——均未采用。

### D-003 执行层只实现 4 个避险 action
`remove_liquidity / swap / repay / withdraw`。避险语义=降低敞口，`supply`/`borrow` 是加敞口方向，几乎用不到。
约束：prompt 禁止 LLM 产出 `supply`/`borrow`；执行层遇到直接 throw。
覆盖：黄金路径 3 档策略（rank-1/2 用前 3 个；rank-3 加 withdraw）全覆盖。

### D-004 策略"预热真生成 → 缓存 → 黄金路径冻结为已测 fixture"
预热阶段真调 Claude，5 事件全生成进 SQLite；推理面板展示真实 tool_use 输出。
黄金路径（depeg）那条 entry：人工验证其 `amount_pct` 能干净解析成 calldata 且 HF 安全后，**冻结**为执行层单元测试的黄金样本，demo 永走已验证参数。
**附带修正**：rank-1 定稿为 撤 Curve LP(100%, 偏好 WETH) → swap WETH→**USDT** → repay AAVE **USDT** 债务(如 30%)。修掉原示例"换成 USDC 却去还 USDT 债"的逻辑 bug；不改 setup-testnet 仓位结构（AAVE 债务仍 USDT 80k）。

### D-005 用户签名 = MetaMask 逐笔顺序签 + setup 预授权 spender
红线：绝不代签。
为压低弹窗：在 `setup-testnet` 阶段预先 approve 所有 spender（Curve 池 / Uniswap router / AAVE Pool）。demo 现场 rank-1 只签 3 笔真正动作交易。
执行层仍保留 allowance 检查逻辑（不足才插 approve），保证工程严谨；demo 路径上跑出来是纯 3 笔。
未采用：approve 也现场签（~6 弹窗，冗长易卡）；EIP-5792 批量（MetaMask+Tenderly 支持不稳）。

### D-006 签名前预演 = 真实 Tenderly bundle 模拟为主、估计值兜底、非阻塞
Dialog 跑 `tenderly_simulateBundle` 展示真实预测 asset_changes + gas（透明度亮点，呼应 AI for Transparency award）。
模拟失败/超时 → 自动退化展示策略自带 `expected_value_preserved_pct` / `estimated_gas_usd`，用户照常签名。黄金路径永不因模拟挂掉而中断。
降级链：simulateBundle 不稳 → 逐笔 `eth_call` 防 revert。

### D-007 预热严格赛前烤好（cached-only），demo 零 LLM 调用
红线："❌ 把 LLM 实时调用放在 demo 关键路径上"。
上台前 `pnpm strategy:prewarm` 生成全部缓存。demo 现场连钱包后的"Agent 正在分析…"进度动画是**回放已缓存结果**（1-2s）。LLM 完全不在演示关键路径上。
Agent 智能性通过：推理面板的真实输出 + depeg/slashing 判断差异来证明，不靠现场转圈。

### D-008 演示 3 个事件，深度分层
| 事件 | 角色 | 程度 |
|---|---|---|
| `evt_wsteth_depeg` | 黄金路径主角 | 完整 + 真实上链 + 10/10 已测 |
| `evt_lido_slashing` | 判断深度搭档 | 完整策略矩阵+简报+拓扑高亮；同引擎尽力可执行，**不作 10/10 承诺**；现场与 depeg 并排对比 rationale |
| `evt_usdc_depeg` | 广度展示 | 完整策略矩阵+简报+拓扑点亮**不同节点** |
其余 2 个（`aave_utilization_spike` / `oracle_deviation`）：有时间则一起进缓存（可点、有简报有策略），P2，不进主演示脚本。

---

## 5. 黄金路径端到端（必须 10/10）

连钱包 → 链上读到 ~$500K 仓位 → 点 `wstETH 脱锚` → 1-2s 回放缓存简报 + 3 策略 → 选 rank-1 → Dialog 真实模拟(HF 1.85→2.4 等) → 逐笔签 3 笔（撤 Curve LP → swap WETH→USDT → repay USDT）→ 3 个 tx hash + Tenderly explorer → 仓位刷新看到变化。

---

## 6. 沿用文档既定（默认确认，无异议）

- **市场快照**：不实时拉 DefiLlama，用预录 `data/market-snapshot.json` 静态喂 LLM。
- **事件触发**：UI 按钮 → `POST /api/events/[id]/trigger` → 纯 SQLite 查缓存 <50ms 返回 → 前端进"响应模式"；命中缓存绝不调 LLM。
- **UI 范围（P1）**：React Flow 拓扑（受影响节点变红）、AI 推理面板（展示 tool_use 原始 input/output）、3 张策略卡（rank 1/2/3 视觉区分）。

---

## 7. 错误处理 / Fallback 纪律

- LLM 永不在 demo 关键路径（D-007）。
- 模拟挂 → 退化展示估计值，不阻塞签名（D-006）。
- `simulateBundle` 不稳 → 降级逐笔 `eth_call`（D-006）。
- 任一笔签名失败 → 进度条停在该步、显示 revert 原因、可重试。
- 黄金路径策略参数已冻结、执行层对其有单元测试（D-004）。

---

## 8. 测试 / 验收

- 执行层 4 个 action：hardcoded 输入 → 期望 calldata 单元测试。
- 黄金路径 rank-1：冻结 fixture 的端到端模拟 + 上链验证。
- T3.6 连续 10 次演练，≥8 次完整无错，失败 2 次能 30s 内重试成功。

---

## 9. 下游文件改动清单（均属 CLAUDE.md "高风险动作"，需逐项批准后才动手）

| 文件 | 改动 |
|---|---|
| `docs/data-contracts.md` | 修 rank-1 示例 USDT 不一致（D-004）；§样例3 低暴露场景 `steps.minItems` 决策 |
| `docs/strategy-planner.md` | 同步修正示例；明确禁止 `supply`/`borrow`（D-003）；路径是否移入 `docs/prompts/` |
| `docs/risk-events.md` | **新建**：5 事件定义 + depeg/slashing 区分 |
| `CLAUDE.md` | 落地 D-002/D-003/D-007/D-005；Next.js 版本统一 |
| `TASKS.md` | T1.3/T1.4/T2.1/T2.4/T2.5 按新决策调整；黄金路径冻结为显式任务 |
| `AGENTS.md` | 补项目级 agent 规则（目前仅 Next.js 提示） |
| `docs/decisions.md` | **新建**：D-001…D-008 |

---

## 10. 待解微决策（在文件改动阶段一并定）

1. **`docs/prompts/` 路径**：现实际文件在 `docs/strategy-planner.md`（平铺），但全项目引用 `docs/prompts/strategy-planner.md`。需定：移动文件对齐引用，还是改引用对齐现状。（移动文件 = 高风险动作）
2. **低暴露场景 `steps.minItems`**：strategy-planner §样例3 暴露 `minItems:1` 在零敞口场景无合理步骤可填。方案 A（放宽到 `minItems:0`，更诚实）vs 方案 B（名义步骤）。改 schema = 高风险动作，须先确认。
3. **Next.js 版本**：CLAUDE.md 草稿中出现过 14 与 16，以最新 16 为准（待确认）。
