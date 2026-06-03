# Risk Events Catalog

**5 个预定义风险事件的权威定义。**

- 字段对齐 `lib/types/events.ts` 的 `RiskEventDefSchema`：`id / name / description / affected_tokens / downstream_impact / historical_reference`。
- `affected_tokens` 只能取 `TokenSymbol`：`WETH | wstETH | stETH | USDC | USDT | DAI`。
- 本文件是 `data/risk-events.json`（T2.3 生成）的来源；改动事件库属高风险动作（见 `CLAUDE.md`）。
- 演示分层见文末（D-008）。

---

## evt_wsteth_depeg — wstETH/ETH 脱锚 > 3%

- **affected_tokens**: `["wstETH", "stETH"]`
- **description**: wstETH 相对 ETH 的市场价格偏离超过 3%，通常反映赎回队列拥堵或市场恐慌；属**市场性事件，脱锚可能修复**。
- **downstream_impact**:
  - AAVE 上 wstETH 抵押品估值下降，相关账户 LTV 上升、HF 下降
  - Curve wstETH/ETH 池失衡，套利消耗稳定侧流动性
  - Uniswap V3 wstETH/ETH 区间仓位 IL 加剧
- **historical_reference**: 2022-06 stETH 折价至 7%（Celsius / 3AC 危机期间）

## evt_usdc_depeg — USDC 脱锚 > 1%

- **affected_tokens**: `["USDC"]`
- **description**: USDC 相对 1 美元偏离超过 1%，通常源于储备银行风险或赎回挤兑。
- **downstream_impact**:
  - 钱包闲置 USDC 及 AAVE 上 USDC 抵押品直接缩水
  - Uniswap V3 含 USDC 的 LP 仓位价值与区间被打乱
  - 以 USDC 计价的避险目标失去"安全资产"地位
- **historical_reference**: 2023-03 SVB 倒闭，USDC 一度跌至 ~$0.88

## evt_aave_utilization_spike — AAVE V3 单一资产 Utilization > 95%

- **affected_tokens**: `["USDT"]`
- **description**: 钱包在 AAVE 借出的 USDT 利用率突破 95%，反映该资产被大规模借空（挤兑）；借款 APY 阶梯式飙升、可借/可提流动性收紧。
- **downstream_impact**:
  - 浮动利率借款成本骤增，持仓套利空间被吞噬
  - 利用率接近 100% 时，供给方提取与借款方周转都受阻
  - 利率冲高可能连带推动清算
- **historical_reference**: 2023 CRV 大户在借贷市场被挤兑，利率与清算风险骤升

## evt_lido_slashing — Lido 验证者大规模 slashing

- **affected_tokens**: `["wstETH", "stETH"]`
- **description**: Lido 验证者发生大规模 slashing，**每枚 wstETH 对应的底层 ETH 数量永久减少**；与脱锚不同，**价格修复无法弥补**这部分价值折损。
- **downstream_impact**:
  - wstETH/stETH 内在价值下移，且不可逆
  - AAVE 上 wstETH 抵押品实际价值缩水，HF 承压
  - 市场对 LST 信心受冲击，可能叠加脱锚
- **historical_reference**: 历史上的 slashing"担忧"事件（LST 重大尾部风险情景）

## evt_oracle_deviation — Chainlink 预言机偏离 > 2%

- **affected_tokens**: `["wstETH"]`
- **description**: AAVE 使用的 Chainlink 预言机对 wstETH 的报价与真实市场价偏离超过 2%，可能源于预言机延迟、被操纵或市场剧烈波动。
- **downstream_impact**:
  - AAVE 以错误价给抵押品估值 → HF 计算失真
  - 偏高：虚假安全感，真实清算风险被掩盖；偏低：可能触发非必要清算
  - 操纵型偏离常伴随闪电式攻击窗口
- **historical_reference**: Mango Markets（2022）、bZx 预言机操纵攻击

---

## 关键区分：脱锚 vs Slashing（同资产、不同预案）

`evt_wsteth_depeg` 与 `evt_lido_slashing` 都影响 wstETH，但策略路径必须不同——这是 Agent"判断深度"的招牌，pitch 时并排对比：

| 维度 | 脱锚（depeg） | Slashing |
|---|---|---|
| 本质 | 市场性价格错位，**可能修复** | 底层 ETH 支撑**永久减少**，修复无法弥补 |
| rank-1 取向 | 可保留部分 wstETH 长期敞口（HF 安全时） | **无论价格必须减仓**，只问减多少 |
| rationale 关键词 | "等待市场修复 / 限价卖出" | "永久折损 / 强制减仓" |
| 预期保值 | 较高（保留→反弹收益） | 较低（必须锁定折损） |

若 LLM 在 Slashing 下生成的策略与 depeg 雷同，说明它没理解事件本质（检查 `description` 是否清晰 / 升级 prompt v0.2）。

---

## 演示分层（D-008）

| 事件 | 角色 | 演示程度 |
|---|---|---|
| `evt_wsteth_depeg` | 黄金路径主角 | 完整 + 真实上链 + 10/10 已测 |
| `evt_lido_slashing` | 判断深度搭档 | 完整策略矩阵 + 简报 + 拓扑高亮；同引擎尽力可执行，**不作 10/10 承诺**；现场与 depeg 并排对比 rationale |
| `evt_usdc_depeg` | 广度展示 | 完整策略矩阵 + 简报 + 拓扑点亮**不同节点**（USDC 相关） |
| `evt_aave_utilization_spike` | P2 | 有时间则进缓存（可点、有简报有策略），不进主演示脚本 |
| `evt_oracle_deviation` | P2 | 同上 |
