# Demo Runbook — Position Guardian

> T3.6 端到端演练脚本 + 检查清单 + 10 次演练记录表。
> 演示主线 = **黄金路径**：连钱包 → 资产拓扑 → 仓位看板 → 触发 wstETH 脱锚 → 三策略 → AI 推理面板 → 执行 rank-1 → 真实上链 → Explorer → 仓位变化。
> 权威口径见 `docs/decisions.md`（D-012/13/14）与 `CLAUDE.md`。

---

## 0. 每场演示前必做（定稿，约 5 分钟，D-012/D-014）

vnet 块预算：当前账号 **50 块/vnet**（dashboard 显示 `n/50`），setup 吃 13 笔 → 余 ~37 块，**setup + 整轮 10 次演练一个 vnet 就够，无需中途重建**。
**真正的稀缺资源是账户级 RU 配额**（跨 vnet 共享、月度），不是单 vnet 的块数——见 `KNOWN_ISSUES.md`。彩排别做无谓真签，省着用 RU。重建 vnet 仅在仓位被执行改乱时才需要。

1. **Tenderly dashboard**：Create another one → fork mainnet → **Chain ID = 7357**。
2. 拿三个 URL（Public RPC / Admin RPC / Explorer），更新 `.env.local`（高风险，回显确认后改）：
   - public id → `TENDERLY_RPC_URL` / `NEXT_PUBLIC_TENDERLY_RPC_URL` / `TENDERLY_EXPLORER_URL` / `NEXT_PUBLIC_TENDERLY_EXPLORER_URL`（4 处）
   - admin id → `TENDERLY_ADMIN_RPC_URL`（1 处）
3. `export PATH="/Users/huiyang/.local/share/nvm/v22.17.1/bin:$PATH"`（每条 node 命令前）
4. `pnpm testnet:setup` → `pnpm testnet:verify`（应 ≈ **$445K**，AAVE debt 80k / HF 1.65）
5. `pnpm strategy:prewarm --force`（LLM 重生成 5 事件 + meta，~68s，**不耗块**）
6. **人工核对定稿**（D-014）：确认 depeg rank-1 可干净执行（见 §1 黄金路径形态）
7. **MetaMask**：把 7357 网络的 RPC URL 改成新 vnet 的 Public RPC（chain id 不变，MetaMask 不会自动换 → 不改会 400，发不出交易）
8. 启动应用：用户自己终端 `pnpm dev`（受限环境用 `pnpm build && pnpm start`）

> **块预算**：黄金路径 rank-1 = 单步 repay = **1 块/次**，setup(13) 后约 37 块空闲 → 10 次 rank-1 真签（~10–20 块）一个 vnet 撑得下。rank-2/3（4–5 笔含直连 swap）更费块且触 M2，仅看预演、不真签。
> **RU 提醒**：每次 trigger/simulate/exec 都耗账户 RU；正式比赛日怕中途耗尽可临时开新账号专用或升级付费（彩排免费够用）。

---

## 1. 黄金路径形态（本场定稿，以当场 DB 为准 — D-014）

触发 `evt_wsteth_depeg`（severity = medium）后的三档策略（**当场 `strategy_cache` 内容**，每次 prewarm 可能微变，演示前用 §0.6 核对）：

| rank | 档位 | steps | 协议 | 块 |
|---|---|---|---|---|
| **1（演示主线）** | 保守 | `repay USDT 50% 债`（闲置 USDT 还 ~40k，HF 1.65→~2.5） | 仅 AAVE | 1 |
| 2 | 中性 | repay 50% + Curve 撤 50%(出 WETH) + withdraw wstETH 30% | AAVE + Curve | 3 |
| 3 | 激进 | repay 100% + Curve 撤 100% + withdraw 100% + swap wstETH→USDC | AAVE + Curve + (Uni)swap | 4+ |

- **rank-1 干净性**：单步 repay，AAVE 对 USDT 已预授权（setup 第 13 笔）→ **现场零 approve 弹窗，只签 1 笔**；repay-only HF 只升不降；不碰 swap、不触 M2。
- **多协议广度**叙事由 rank-2/3 + UniV3 仓位（pos_003 $126K）承载，**不放在 rank-1**（D-013/D-014）。
- **fixture vs DB（避免误读）**：冻结的 `data/fixtures/golden-wsteth-depeg.json` 的 rank-1 是 **2 步（repay + 撤 Curve 20%）**，仅供执行层单测；**demo 现场以当场 prewarm 的 DB 为准**（可能是单步 repay，本场即如此）。两者不同是预期的（D-014：fixture≠demo 运行路径），**以"演示前定稿"的当场 DB 为权威**。
- rank-3 含直连 swap（M2 已知风险）：**演示不签 rank-3 真交易**；如需展示，停在预演 Dialog 看「模拟显示该方案会失败 → 禁用签名」即可（正好佐证安全拦截）。

---

## 2. 演示逐步脚本（约 3 分钟）

| # | 操作 | 预期画面 | 计时 |
|---|---|---|---|
| 1 | 打开应用，点 RainbowKit ConnectButton 连 MetaMask（7357 网络） | 顶栏显示地址；资产拓扑 + 仓位看板加载（先 Skeleton 后数据） | 0:00 |
| 2 | 看仓位看板 | 总值 ≈ **$445K**；AAVE / Curve / UniV3 / Idle 四类卡片；AAVE HF 1.65 | 0:15 |
| 3 | 看资产拓扑（React Flow） | 钱包→协议→资产节点图 | 0:30 |
| 4 | 右侧「风险事件」面板点 **wstETH/ETH 脱锚** | 「触发中…」<1s → 顶部红色简报 banner（severity medium、敞口 ~$282K/63%）+ 拓扑 wstETH 节点高亮 | 0:45 |
| 5 | 看三策略卡（rank 1/2/3） | 保守/中性/激进，rationale 有可读区分；展开「AI 推理过程」 | 1:10 |
| 6 | 展开 AI 推理面板 | model `claude-opus-4-8`、耗时、in/out tokens、system prompt 节选、tool_use raw JSON | 1:30 |
| 7 | rank-1 卡点「执行此方案」 | 预演 Dialog 打开，「Agent 正在预演交易…」 | 1:45 |
| 8 | 看预演结果 | 来源 = **Tenderly 真实模拟**；预期资产变化（USDT 付出 ~$40k）；预估 gas；交易步骤（1 笔） | 2:00 |
| 9 | 点「确认并签名（1 笔）」→ MetaMask 弹窗签名 | 执行进度：sending（黄脉冲）→ confirmed（绿）+ tx hash 链接 | 2:20 |
| 10 | 点 tx hash ↗ | 跳 Tenderly Explorer，评委看到真实交易 | 2:40 |
| 11 | 回主页 | 仓位自动刷新：AAVE debt **80k→40k**、HF 升高 | 2:55 |

**对比深度**（可选，D-008）：触发 `Lido 验证者大规模 slashing`（severity critical），对比 rank-1 — 脱锚是「保守还债保留上行」，slashing 是「不可逆、强制减仓」，体现 AI 判断深度。

---

## 3. 故障检查清单（演示前逐项验）

- [ ] **网络断**（关 wifi）：仓位读取失败 → 红色 Alert「读取仓位失败」，不白屏 ✅（已验证现状满足）
- [ ] **MetaMask 拒签**：执行进度停在该步，显示「执行失败，已停在失败步骤」+ 错误 ✅
- [ ] **MetaMask 卡住**：关弹窗重开 Dialog 重签；Dialog 每次打开重跑预演（`handleOpenChange` reset）
- [ ] **未预热钱包**触发：红字「该钱包尚未预热策略，请先运行 pnpm strategy:prewarm」✅
- [ ] **模拟不可用**（admin RPC 慢/挂）：预演来源退化「策略估算」，用户仍可签（D-006，非阻塞）✅
- [ ] **rank-3 直连 swap revert**：预演 `ok:false` → 「模拟显示该方案会失败」+ 禁用签名 ✅（M2 安全拦截）
- [ ] **块耗尽**：交易发不出 → 重建 vnet（§0）
- [ ] **不同分辨率**：1440 / 1920 宽度布局正常（`max-w-6xl`，lg 双栏）
- [ ] **LLM API 挂**：不影响 demo（D-007 零 LLM 调用，全走缓存）

---

## 4. 10 次连续演练记录表

完成标准：10 次 ≥ 8 次完整无错；失败的能 30s 内重试成功；断网不崩。
（每次只跑黄金路径 rank-1 真签 = 1 块；50 块/vnet 一轮足够，仓位被改乱才重建。）

| # | 结果 | 失败环节 | 重试是否 30s 内成功 | 备注 |
|---|---|---|---|---|
| 1 |  |  |  |  |
| 2 |  |  |  |  |
| 3 |  |  |  |  |
| 4 |  |  |  |  |
| 5 |  |  |  |  |
| 6 |  |  |  |  |
| 7 |  |  |  |  |
| 8 |  |  |  |  |
| 9 |  |  |  |  |
| 10 |  |  |  |  |

**汇总**：成功 __/10；失败环节归类 → 修复 commit；接受不修的小 bug 记入 `KNOWN_ISSUES.md`。
