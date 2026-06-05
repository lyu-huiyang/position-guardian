# 信号层（事件触发）

> 占位导航文档。权威设计见 design spec（§3 单元 4）与 `docs/decisions.md`（D-008 演示事件分层）。

- **职责**：UI 按钮触发预定义事件 → 纯 SQLite 查 `strategy_cache`（<50ms）→ 推前端，命中缓存绝不调 LLM。
- **事件库**：`docs/risk-events.md` → `data/risk-events.json`。
- **实现**：`lib/events/catalog.ts` + API `/api/events/*`（T2.3）。
