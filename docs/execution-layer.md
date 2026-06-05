# 执行层（链上 Agency 证明）

> 占位导航文档。权威设计见 design spec（§3 单元 5/6）与 `docs/decisions.md`（D-003 仅 4 action、D-005 预授权签名、D-006 非阻塞模拟）。

- **职责**：`Strategy` → pct 转绝对值 → 构造 4 类 action（swap/remove_liquidity/withdraw/repay）calldata → Tenderly 模拟（非阻塞）→ MetaMask 逐笔签名上链。
- **黄金路径**：撤 Curve LP → swap WETH→USDT → repay AAVE USDT（D-001）。
- **实现**：`lib/chain/actions/`、`lib/strategy/{resolve,buildExecution}.ts`、`lib/chain/simulate.ts`、`lib/hooks/useExecuteStrategy.ts`（T2.4–T2.6）。
