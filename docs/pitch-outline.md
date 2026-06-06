# Position Guardian — Pitch Slides 大纲（定稿）

> T3.7 Part B 的定稿内容大纲，供 **frontend-slides skill**（zarazhangrui，HTML 演示 + Vercel 部署）生成。
> 语言：**中英混合**（标题/术语英文、要点中文）。页数：**7 页**。5 分钟路演。
> 顺序：**B —— Demo 前置**（在架构之前）。

## 已定决策
- 输出：HTML 网页 deck（frontend-slides skill），可部署 Vercel/GitHub Pages。
- 语言：中英混合。
- 顺序：痛点 → 解决方案(含心智模型) → **Demo 镇页** → 架构(回扣 demo) → 为何是 Agent → Roadmap → Team。
- 开场案例：**2026-04 KelpDAO 跨链桥漏洞 → 蔓延 AAVE 挤兑**（已联网核实，见下）。
- 团队署名：**Lyu Huiyang** + GitHub `https://github.com/lyu-huiyang`。
- 衔接胶水：Slide 2 结尾固定心智模型 `连钱包 → 预生成策略 → 事件触发 → 一键执行`；Slide 4(架构) 开场回扣 demo。
- 图表数字口径：slide 上只放 1–2 个最稳数字，别堆叠（不同来源数字不一，易被追问）。

---

## Slide 1 — When Contagion Hits: *Minutes to React*
- 锚点（一行，数字取一致口径）：**2026.04 KelpDAO 跨链桥漏洞（$292M）蔓延至 AAVE，Standard Chartered 称之为 "bank run"，48h 内 DeFi TVL 蒸发约 $13B**
- 普通 DeFi 用户仓位散落 AAVE / Curve / Uniswap → 事件来袭只有几分钟
- 不知道**哪些仓位受冲击**、**该做什么**；手动跨协议拆仓慢且易错 → **错过窗口 → 清算/损失**
- 视觉：跨链桥 → LST 脱锚 → AAVE 挤兑的传染链 + 倒计时时钟

## Slide 2 — Solution: *Position Guardian*
- 一句话：**DeFi 用户的个性化风险预警 + 一键链上避险 AI Agent**
- 连钱包 → Agent **预生成**每个仓位 × 每类事件的避险策略矩阵（缓存）
- 事件触发 → 5 秒内：个性化简报 + 3 套策略（稳健→激进）+ 一键签名上链
- 核心范式：**LLM 规划 · 代码执行 · 链上动作即证据**（AI Agent × Blockchain）
- 结尾心智模型（胶水）：**Predict → Brief → Execute**（连钱包 → 预生成 → 触发 → 一键执行）
- 视觉：产品一屏截图 + 三动词

## Slide 3 — Demo: *Golden Path*（镇页，live 优先 / 备份视频兜底）
- 连钱包 → **资产拓扑点亮受影响仓位**（React Flow）→ 红色个性化简报 banner
- **AI 推理过程**面板：真实 model / token / tool_use 原始输出（透明度）
- 选 rank-1（wstETH 脱锚，单步 repay）→ 签名前预演 → MetaMask 签 → **真实交易 Explorer 可查** → 仓位变化
- 视觉：黄金路径关键 3–4 帧截图（拓扑高亮 / 三策略 / 预演 Dialog / Explorer tx）

## Slide 4 — Architecture: *Three Layers*（开场回扣 demo）
- 回扣胶水：*"你刚看到 5 秒出策略 + 一笔真实上链——背后是三层："*
- **离线层**：连钱包即调 Claude 预生成策略矩阵 → 缓存 SQLite（演示零延迟、零 LLM 上台）
- **信号层**：事件触发 → 匹配缓存 → 推前端（<50ms）
- **执行层**：策略 → calldata → **Tenderly 模拟** → 用户签名 → 真实上链
- 关键工程：**LLM 给百分比、代码算绝对值**
- 视觉：三层架构图（数据自上而下流）

## Slide 5 — Why It's an *Agent*, Not a Dashboard
- **Agency**：真实链上交易 = 会"动手"，不只是看板
- **判断深度**：同是 wstETH，脱锚→"等修复/限价" vs slashing→"不可逆强制减仓"（策略路径不同）
- **安全/透明**：签名前 Tenderly 模拟，**发现会 revert 的危险路径主动拒签**（实例：wstETH→USDC 无直连池，单跳执行器→模拟前置拦截、禁签）
- **工程**：手写 agent loop（不用 LangChain）· zod 全边界校验 · 绝不代签
- 承载 Special Award（Security/Risk Agent · AI for Transparency）

## Slide 6 — Roadmap
- 生产级**事件订阅**（实时数据流替代手动触发）
- **多链** + 跨协议传染建模（项目最初洞察，呼应开场 KelpDAO 事件）
- **EIP-7702 单签原子执行**：多步避险塌缩成一笔、一次签名、全或全无（兼顾一键 UX 与非托管）
- 视觉：演示版 → 生产版 演进箭头

## Slide 7 — Team & Ask
- 一人 72h 完成端到端可演示产品（完成度 + 工程深度）
- **Web2 风控背景** → 风险事件库 / HF 安全 / 策略分档的专业可信度
- 署名：**Lyu Huiyang** · GitHub `https://github.com/lyu-huiyang`
- 收尾一句 + 仓库链接

---

## 开场案例核实（2026-04 KelpDAO → AAVE）
- 2026-04-18：KelpDAO 的 rsETH 跨链桥被攻击（LayerZero 配成最弱的 1-of-1 DVN、单验证者），损失 **$292M**。
- 传染进 AAVE：攻击者用无背书 rsETH 当抵押借出资产 → AAVE 潜在损失最高约 **$230M**、坏账估 **~$124M**；rsETH 面临约 **15% 脱锚**。
- 挤兑：Standard Chartered 称 "bank run"——约 **$17B** 从 AAVE 撤出、存款骤降约 **38%**；两天 DeFi TVL 蒸发 **~$13B**。
- 行业救援：AAVE 牵头 "DeFi United"，承诺 **$300M+**。
- Sources:
  - https://www.coindesk.com/news-analysis/2026/04/19/defi-is-dead-crypto-community-scrambles-after-usd292-million-hack-exposes-cross-chain-risks
  - https://www.coindesk.com/tech/2026/04/20/aave-could-face-up-to-usd230-million-in-losses-after-kelp-dao-bridge-exploit-triggers-defi-chaos
  - https://www.coindesk.com/markets/2026/04/20/defi-tvl-drops-more-than-usd13-billion-in-two-days-following-kelp-dao-hack
  - https://www.coindesk.com/business/2026/04/29/defi-shaken-by-usd292-million-hack-but-showing-resilience-standard-chartered-says

## 生成提示（给 frontend-slides skill）
- 严肃技术质感、深色主题、无 emoji 装饰（CLAUDE.md demo 层纪律）。
- 16:9，每页主信息 ≤7 行。
- demo 页用真实产品截图（可后补）。
