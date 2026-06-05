# 离线层（LLM 规划）

> 占位导航文档。权威设计见 `docs/superpowers/specs/2026-06-02-position-guardian-design.md`（§3 架构、单元 3）与 `docs/decisions.md`（D-004 生成→冻结、D-007 cached-only）。

- **职责**：用户连钱包后，调 Claude 为「仓位 × 风险事件」预生成 `StrategyMatrixEntry`，缓存到 SQLite `strategy_cache`。
- **Prompt**：`docs/prompts/strategy-planner.md`。
- **实现**：`lib/strategy/generateMatrix.ts`（T2.1）、`lib/strategy/prewarm.ts`（T2.2）；LLM 客户端/工具 `lib/llm/`（T1.5 已完成）。
