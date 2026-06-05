# Demo Script

> 占位文档，正式逐字稿在 T3.7 填写。

黄金路径流程（见 design spec §5）：连钱包（chain 7357）→ 看 ~$500K 仓位 → 触发 `wstETH 脱锚` → 1–2s 回放缓存简报 + 3 策略 → 选 rank-1 → Dialog 真实模拟 → 逐笔签 3 笔（撤 Curve LP → swap WETH→USDT → repay USDT）→ tx hash + Tenderly Explorer。

本机连接指南见 `README.md`。
