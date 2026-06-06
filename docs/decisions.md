# Decision Log

> 决策日志 — **只增不改**。每条记录 `Context / 选择 / 理由 / 替代方案`。
> 需变更某条决策时，**不修改原条目**，而是追加新条目并标注 `supersedes D-XXX`。
> 修改本文件属高风险动作（见 `CLAUDE.md`）。
> 决策的整体设计背景见 `docs/superpowers/specs/2026-06-02-position-guardian-design.md`。

## 模板

```
## D-XXX — <一句话标题>
- 日期: YYYY-MM-DD
- 状态: Accepted | Superseded by D-YYY
- Context: 为什么需要做这个决策
- 选择: 最终决定
- 理由: 为什么这么选
- 替代方案: 考虑过但未采用的方案及原因
- 影响: （可选）受影响的文件 / 模块
```

---

## D-001 — 黄金路径 = wstETH 脱锚 → rank-1 真实上链
- 日期: 2026-06-02
- 状态: Accepted
- Context: 72h 单人开发，需要一条端到端、绝对稳定的演示主线作为全程纪律的锚点。
- 选择: 以 `evt_wsteth_depeg` 的 rank-1 策略（撤 Curve LP → swap WETH→USDT → repay AAVE）作为唯一"黄金路径"，打到 10/10 稳定；其它事件/策略均为围绕它的"广度"，时间不够随时可砍。
- 理由: 该 rank-1 同时触及 Curve + Uniswap + AAVE 三协议，多协议故事最丰满；且能与 `evt_lido_slashing` 配对展示"判断深度"。
- 替代方案: USDC 脱锚（执行最轻但故事弱）；AAVE 挤兑（单协议、缺协议间流转的视觉）——均未选为主角。

## D-002 — 仓位数据用 viem 直读 Tenderly RPC（弃用 DeBank）
- 日期: 2026-06-02
- 状态: Accepted（**supersedes** CLAUDE.md 技术决策表"用户仓位数据: DeBank Cloud API"）
- Context: 仓位状态只存在于私有 Tenderly Virtual TestNet（fork），DeBank 索引真实主网。
- 选择: 用 viem 直接读 Tenderly RPC（AAVE `getUserAccountData`+reserves、Curve LP 余额+池组成、Uniswap V3 NFT position）。
- 理由: DeBank 几乎必然看不到 vnet 状态（会返回空）；viem 直读 100% 稳定，且符合"演示路径无外部服务硬依赖"纪律。
- 替代方案: 坚持 DeBank（失效风险）；写死结构+读实时数字的混合方案（更省但通用性叙事弱）——均未采用。
- 影响: 删除 `DEBANK_API_KEY` env；`lib/positions/` 主路径为链上读取。

## D-003 — 执行层只实现 4 个避险 action（schema 级删除 supply/borrow）
- 日期: 2026-06-02
- 状态: Accepted
- Context: 避险语义=降低敞口；6 个 action 中 supply/borrow 是加敞口方向。
- 选择: 仅实现 `remove_liquidity / swap / repay / withdraw`，并从 `StrategyActionSchema` 的 enum 中**直接删除** `supply` 与 `borrow`。
- 理由: 黄金路径 3 档策略全覆盖；从 enum 删除让 LLM 物理上无法产出，比仅靠 prompt 文字约束更稳健。
- 替代方案: 6 个全实现（supply/borrow 成死代码）；enum 留 6 个、仅 prompt 限制+执行层 throw（不如 schema 级稳）——均未采用。
- 影响: `data-contracts.md` + `docs/prompts/strategy-planner.md` 的 action 列表/参数表/JSON schema 同步收到 4 个。

## D-004 — 策略"真生成 → 缓存 → 黄金路径冻结为 fixture"
- 日期: 2026-06-02
- 状态: Accepted
- Context: 既要"AI 现场生成"的可信度，又要执行层 10/10 确定性。
- 选择: 预热阶段真调 Claude 生成全部 5 事件并缓存；推理面板展示真实 tool_use 输出；黄金路径那条 entry 人工验证 `amount_pct` 可干净解析成 calldata 且 HF 安全后**冻结**为执行层单测的黄金样本。rank-1 的 swap 目标定为 **USDT**（与 repay USDT 自洽，修正原示例换 USDC 却还 USDT 的逻辑 bug）。
- 理由: 真实 AI + 确定性执行兼得。
- 替代方案: 黄金路径完全手写（AI 故事弱）；每次信任实时产出（10/10 稳定性风险高）——均未采用。

## D-005 — 逐笔签名 + setup 阶段预授权所有 spender
- 日期: 2026-06-02
- 状态: Accepted
- Context: 红线"绝不代签"；但 approve 现场签会让 rank-1 变成 ~6 个 MetaMask 弹窗。
- 选择: 用户用 MetaMask 逐笔顺序签名；在 `setup-testnet` 阶段预先 approve 所有 spender（Curve 池 / Uniswap router / AAVE Pool）。执行层仍保留 allowance 检查（不足才插 approve），但 demo 路径只签 3 笔动作。
- 理由: 既保留完整执行逻辑的工程严谨，又把演示弹窗压到最低、最稳。
- 替代方案: approve 现场签（弹窗多、易卡）；EIP-5792 批量签名（MetaMask+Tenderly 支持不稳）——均未采用。

## D-006 — 签名前预演：真实 Tenderly 模拟为主、估计值兜底、非阻塞
- 日期: 2026-06-02
- 状态: Accepted
- Context: 签名前需展示预期效果；`tenderly_simulateBundle` 有认证/稳定性风险。
- 选择: Dialog 跑真实 bundle 模拟展示 asset_changes + gas；失败/超时则自动退化展示策略自带估计值，用户照常签名。黄金路径永不因模拟挂掉而中断。
- 理由: 透明度亮点（呼应 AI for Transparency award）+ demo 稳定性兜底。
- 替代方案: 只做逐笔 `eth_call`（拿不到真实预测数字）；完全跳过预演（丢卖点+安全检查）——作为降级链，非首选。

## D-007 — 预热严格赛前烤好（cached-only），demo 零 LLM 调用
- 日期: 2026-06-02
- 状态: Accepted
- Context: 红线"不把 LLM 实时调用放在 demo 关键路径"。
- 选择: 上台前 `pnpm strategy:prewarm` 生成全部缓存；demo 现场"Agent 分析中"动画为回放缓存（1-2s），LLM 完全不在演示路径。
- 理由: 零延迟零失败风险；Agent 智能性通过推理面板真实输出 + depeg/slashing 判断差异证明。
- 替代方案: 现场真跑预热（把网关延迟/失败搬上舞台）——仅作为网络良好时的彩蛋，非主路径。

## D-008 — 演示 3 个事件，深度分层
- 日期: 2026-06-02
- 状态: Accepted
- Context: 既要"判断深度"又要"广度"，但时间有限。
- 选择: depeg（黄金路径，完整+上链+10/10）、lido_slashing（判断深度搭档，同引擎尽力可执行、不作 10/10 承诺、现场与 depeg 并排对比）、usdc_depeg（广度，拓扑点亮不同节点）；另 2 个事件有时间则进缓存（P2，不进主脚本）。
- 理由: 一条打磐石 + 深度对比 + 广度展示，性价比最高。
- 替代方案: 5 个全演全可执行（挤掉黄金路径打磨时间）；只演 depeg+slashing（缺广度）——均未采用。

## D-009 — strategies.steps 的 minItems 放宽到 0
- 日期: 2026-06-02
- 状态: Accepted
- Context: 零敞口场景（钱包对某事件无暴露）下没有合理步骤可填，原 `steps.minItems: 1` 会逼 LLM 编造名义步骤。
- 选择: `StrategySchema.steps` 由 `.min(1)` 放宽到 `.min(0)`，允许空 steps 表示"无需操作"。
- 理由: 更诚实，UI 上"无需操作"也更清晰。
- 替代方案: 保持 minItems:1、要求 LLM 给名义步骤（表达不干净）——未采用。
- 影响: `data-contracts.md` 的 `StrategySchema` 与 `docs/prompts/strategy-planner.md` 的 JSON schema 同步。

## D-010 — strategy-planner.md 移入 docs/prompts/
- 日期: 2026-06-02
- 状态: Accepted
- Context: 全项目（CLAUDE.md / data-contracts / TASKS）均引用 `docs/prompts/strategy-planner.md`，但文件实际平铺在 `docs/`。
- 选择: `git mv docs/strategy-planner.md docs/prompts/strategy-planner.md`，对齐所有引用与 CLAUDE.md 文件结构章节。
- 理由: 让现有引用全部生效，符合既定目录结构。
- 替代方案: 保留平铺、改所有引用——改动点更多且偏离原结构，未采用。

## D-011 — 自定义 chain id 7357（fork mainnet）
- 日期: 2026-06-02
- 状态: Accepted（**supersedes** CLAUDE.md"Tenderly Virtual Testnet... chain id 必须设为 1"）
- Context: fork 来源=mainnet（决定真实合约地址）与 chain id 取值是两件独立的事；MetaMask 以 chain id 标识网络，若用 1 则与真实主网冲突，无法干净地让钱包路由到 Tenderly RPC（交易会发往真主网）。
- 选择: Virtual TestNet fork mainnet，但 **chain id = 7357**（未注册、leetspeak "TEST"、不与已知链冲突）。
- 理由: 钱包可加一个 RPC 指向 Tenderly 的专属网络、不与真主网打架；合约地址由 fork 来源决定，与 chain id 取值无关，仍全为真主网地址。是 fork 测试网的通用做法（Anvil 31337 同理）。
- 替代方案: 坚持 chain id 1（MetaMask 路由麻烦、易翻车）——未采用。
- 影响: `lib/types/common.ts` `ChainIdSchema = z.literal(7357)`；`data-contracts.md` 示例 JSON 的 `chain_id` 改 7357；viem 用自定义 chain 对象；wagmi config 用该 chain。

## D-012 — 免费 Tenderly 层：setup 精简 2 笔 swap 预授权以腾块（amends D-005）
- 日期: 2026-06-03
- 状态: Accepted（**amends D-005** 的"预授权所有 spender"）
- Context: 免费 Virtual TestNet 每个 vnet 仅 20 个虚拟块；`setup-testnet` 的真实交易已吃到 ~19/20，没有空间执行黄金路径（golden rank-1 = 2 笔需 2 块），更撑不住 Day 3 的 10 次彩排。
- 选择: `setup-testnet` 去掉 2 笔 swap-router 预授权（WETH/wstETH → UniV3 SwapRouter02），仅保留 `USDT→AAVE(repay)`。黄金路径（repay + remove_liquidity）不 swap、不受影响；需要 swap 的 rank-2/3 / slashing 策略由 `buildExecution` 的 allowance 检查在执行时自动补 approve（多 1 笔、可接受）。
- 理由: 在免费层腾出执行黄金路径所需的块；保留 D-005 的核心（黄金路径现场只签动作、无 approve 弹窗）。
- 替代方案: 升级 Tenderly 拿无限块（最稳，但要花钱，用户暂选免费）；保留全部预授权（黄金路径无块可执行）——均未采用。
- 影响: `scripts/setup-testnet.ts` 第 5 步；每次重建 vnet 用精简版 setup；Day 3 彩排仍需按需重建 vnet（或后续升级）。

## D-013 — 黄金路径 rank-1 实际形态 = idle-USDT 直接还款（amends D-001 / D-004 的 step 描述）
- 日期: 2026-06-03
- 状态: Accepted（**amends** D-001、D-004 对黄金路径 step 形态的描述；两者原条目按"只增不改"保留不动，以本条为准）
- Context: 在 D-004"真生成→冻结"下，T2.1 让 Claude 真实生成 `evt_wsteth_depeg` 策略矩阵并冻结 rank-1 为黄金样本（`data/fixtures/golden-wsteth-depeg.json`）。该冻结 entry 与 D-001/D-004 当初设想的 step 形态不同，需以决策记录对齐，避免文档漂移误导。
- 选择: 黄金路径 rank-1 的权威形态 = **step1 `repay` USDT（`amount_pct_of_debt:1`，用钱包闲置 ~80k USDT 直接还清 AAVE 债务）+ step2 `remove_liquidity` Curve 20%，无 swap**。D-001 的"撤 Curve LP → swap WETH→USDT → repay"与 D-004 的"rank-1 swap 目标定为 USDT"描述的是早期设想，不再是黄金路径实际形态。
- 理由: 钱包本就持有 80k 闲置 USDT（=借款额），直接还款比"撤 LP→swap→还款"少一笔 swap、省 gas、契合 D-012 省-block；LLM 自主选此路径正体现 D-004"真生成"价值。已 `exec:run` 真实上链验证（debt $80k→$0、Curve LP↓、无 dust，见 D-012 / 评审 C1）。
- 替代方案: 让 fixture 回退到含 swap 的版本（更差、多耗 block、违背"冻结真生成结果"）——未采用。
- 影响:
  - `data/fixtures/golden-wsteth-depeg.json` rank-1（权威黄金样本）。
  - **pitch 修正**：黄金路径 rank-1 实际触及 **AAVE + Curve 两协议**（非 D-001 设想的三协议）；多协议"广度"由 rank-2/3（含 Uniswap swap）与 Uniswap V3 仓位（pos_003）共同承载，演示叙事应据此调整。
  - fixture 中 swap 步的 `protocol` 标注已由 `curve` 更正为 `uniswap_v3`（评审 M3；执行层按 `action` 而非 `protocol` 分派，仅语义清理）。

## D-014 — demo 黄金路径执行读 strategy_cache（DB），fixture 仅执行层单测；确定性靠"演示前定稿"
- 日期: 2026-06-03
- 状态: Accepted（澄清 D-001/D-004/D-013 在运行期的落地）
- Context: 触发事件时 UI 走 trigger API 读 `strategy_cache`（prewarm 写入）。T3.5 的 `prewarm --force` 会用 LLM 重新生成全部策略，故 DB 内容随每次 prewarm 刷新、与冻结的 `data/fixtures/golden-wsteth-depeg.json` 分叉（实测：fixture rank-1 = repay-all + remove Curve 2 步；重生成后 DB rank-1 = remove Curve 单步）。
- 选择:
  - demo 现场黄金路径**以 DB `strategy_cache` 为准**（体现 D-004"真生成"）；`fixture` 文件**仅**用于执行层单测（`exec:test` / `sim:test` / `exec:run --dry`）的确定性回归基线，不参与 demo 运行路径。
  - **确定性靠"演示前定稿"**：每场 demo 前重建满仓 vnet → `pnpm strategy:prewarm --force` → 人工核对 depeg rank-1 可干净执行（amount_pct→calldata、无不可达直连 swap、HF 安全）；核对通过即为该场 demo 的黄金路径（prewarm 后 DB 固定不再变）。
  - D-001/D-004/D-013 描述的 rank-1 step 形态是"某次生成"的快照，不再逐字代表 demo 实际；以"演示前定稿"的当场 DB 内容为准。
- 理由: 兼顾 D-004"真实 AI 生成"卖点与 D-001 现场确定性；fixture 继续守护执行层单测回归基线。
- 替代方案: demo 对 depeg 回退读冻结 fixture（最确定但削弱"真生成"叙事、需改 trigger 分支）——未采用，改用"演示前定稿"。
- 影响: `app/api/events/[event_id]/trigger/route.ts`（读 DB）；演示前清单（重建 vnet + prewarm --force + 核对，见 TASKS）；评审 C：`GET /api/strategies/[wallet]/[event_id]` 已与 trigger 同形返回 `{entry,meta,generated_at}`。
