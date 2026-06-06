# Known Issues

> T3.6 沉淀。**接受不修**的小问题列在此处；黄金路径（wstETH 脱锚 → rank-1 真实上链）不受任何一条影响。
> 演练中新发现的 bug：能修则修并 commit，确认不修才追加到这里。

---

## 不在黄金路径上的已知限制（接受不修）

### M2 — rank-2/3 的直连 swap 在真实 fork 可能因池流动性 revert
- **现象**：激进档（rank-3）含 `swap wstETH/stETH → USDC` 单跳 exactInputSingle；wstETH/USDC 无深度直池时模拟会 `ok:false`。
- **影响**：仅 rank-2/3。黄金路径 rank-1 = 单步 repay，不含 swap，不受影响。
- **缓解**：D-006 模拟非阻塞——`ok:false` 时预演 Dialog 显示「模拟显示该方案会失败」并**禁用签名**，正好佐证安全拦截。当前 prewarm 的 rank-2/3 swap 已偏向 WETH→USDC（流动性好）。
- **决策**：接受。D-008 不承诺 rank-2/3 10/10。演示只真签 rank-1。

### C4 — 链式 swap 的浮点解析
- **现象**：多步链式 swap 的金额解析在某些组合下精度不足。
- **影响**：当前定稿 fixture / 黄金路径不触发。
- **决策**：接受，超出 hackathon 范围。

### resolve 多步"估算运行余额"喂给后续 repay-all（rank-2/3 链，非黄金路径）
- **现象**：`buildExecution` 把一笔 swap 的**估算产出**（`humanOut × 0.97` 折扣）写入运行余额，后续步骤的 "repay/swap 100% of balance" 据此解析绝对额。若真实链上产出低于估算，后一步可能 over-pull → revert。
- **缓解**：`toUnits` 已改为**截断（floor）**、不再半进上取；swap 已加 `from===to`/零额 throw；签名前 Tenderly 模拟（D-006）对真 revert 会拦签。
- **影响**：仅 rank-2/3 含 swap 的链；**黄金路径 rank-1（单步 repay，无 swap）不触**。
- **决策**：接受不深改（彻底修需逐步读链上实额，超范围）。

### 8-route `{ok,data}` envelope helper 未抽象
- **现象**：8 个 API route 各自手写统一响应封装，未提取公共 helper。
- **影响**：纯代码整洁度，无功能影响。
- **决策**：故意跳过（D 略），不在 demo 关键路径。

---

## 运维注意（非 bug，演示前务必处理）

### Tenderly 免费层有两个独立配额（D-012；2026-06-03 实测厘清）
- **per-vnet 块高**：当前账号 **50 块/vnet**（dashboard `n/50`）。setup 13 笔后余 ~37 块，setup + 整轮 10 次 rank-1 演练一个 vnet 够用，不必中途重建。（早期看到的"20 块"是另一账号/plan 状态。）
- **账户级 RU 配额**（真正的瓶颈）：跨所有 vnet 共享的月度计算额度，trigger/simulate/exec/admin-cheat 都消耗。耗尽时**任何写/admin RPC**（`eth_sendRawTransaction`、`tenderly_setStorageAt`…）报 `quota limit for your current plan`，新建 vnet 也救不了——读仍可能正常。换新账号可刷新；正式比赛日怕耗尽可临时开新账号专用或升级付费。
- **省块 ≠ 省 RU**：曾试过把 setup 的 7 笔 approve 改 `tenderly_setStorageAt`（省块到 6），但 brute-force 探槽发了 ~72 次 admin 写、**反把账户 RU 烧爆**；已回退原版 13 笔真 approve（~22 次操作，最省 RU）。结论：块不是瓶颈、RU 才是，原版 setup 即 RU 最优。

### MetaMask RPC 随 vnet 重建更新
- chain id 始终 7357，MetaMask 不会自动换 RPC；重建 vnet 后必须手动把 7357 网络的 RPC 改成新 Public RPC，否则旧 RPC 返回 400、交易发不出（T3.3 现场踩坑）。

### gas USD 为固定 25gwei 估算
- 预演 Dialog 的 gas USD 是 25gwei × ETH 价的估算（UI 已标注「估算」）；真实 gasUsed 来自模拟。fork 环境无法精确对齐真实 gas price，属预期口径（T2.5）。

---

## 演练中已修复（T3.6）

### swap-to-DAI 策略产出在看板"凭空消失"（2026-06-04，已修）
- **现象**：执行 usdc_depeg rank-3（含 2 笔 `USDC→DAI` swap）后刷新，钱包确实收到 ~$96k DAI（tx 已上链），但仓位看板"闲置余额"无 DAI、总值掉得比预期多。
- **根因**：`lib/positions/fetchFromChain.ts` 的 `IDLE_TOKENS` 固定列表只含 wstETH/stETH/WETH/USDC/USDT，**漏了 DAI**（虽然 DAI 已在 `TOKEN_ADDRESSES`/`TOKEN_DECIMALS`/`PRICE_USD`）。读不到 → 不显示也不计入总值。
- **修复**：`IDLE_TOKENS` 增加 `'DAI'`。golden 路径（depeg rank-1 仅 repay）不产 DAI、不受影响；本修复让广度事件（usdc_depeg swap→DAI）数值自洽。
- **注意**：仓位有 5 分钟 SQLite 缓存（`positions_cache`），改后需重启 dev 或等缓存过期/清表才看到新结果。

### prewarm 读到陈旧空仓位 → 全事件 severity=low、策略全"无需操作"（2026-06-05，已修）
- **现象**：重建 vnet 后 setup→verify 显示满仓 $428K，但 `prewarm --force` 生成的 5 事件全 severity=low、三档全 0 步，brief 写"钱包总价值 0 美元"；生成异常快（~15s vs ~30s）。
- **根因**：`prewarm` 读仓位用 `getCachedPositions ?? fetchFromChain`，命中了 `positions_cache` 的**陈旧空快照**——很可能是切到新 vnet 后、setup *之前*，dev server 浏览器加载页面对**空 vnet** fetch 到 $0 并缓存（5 分钟 TTL）。
- **修复**：`lib/strategy/prewarm.ts` 在 `--force`（演示定稿路径）下**绕过 positions 缓存、直读链并刷新缓存**；非 force 保持 cache-first。即时止血用 `DELETE FROM positions_cache` + 重摇 prewarm。
- **辨认**：prewarm 后若 severity 全 low / brief 出现"总价值 0 美元" → 清 `positions_cache` 重摇。
- **附带**：本次同时观察到 LLM 非确定性——某次 depeg rank-1 抽到含 `wstETH/stETH→USDC` 直连 swap（M2、不可达），重摇后回到干净的单步 repay。印证 D-014「演示前定稿需人工核对 rank-1」。

## 演练中新发现（T3.6 期间追加）

### vnet 块耗尽的失败信号（2026-06-03 演练第 1 次观察）
- **复现**：彩排选了 rank-2（中性，3 笔）真签；setup 13 笔 + 前几次操作后 vnet 到 **20/20**，第 3 笔 `withdraw` 报 **`第 N 步失败：An internal error was received.`**（JSON-RPC -32603）。
- **本质**：非代码 bug，是 Tenderly 免费 vnet 块配额满后拒收新交易。UI 正确停在失败步、其余不发送（错误处理达标）。
- **辨认**：凡执行中途出现 `An internal error was received` / -32603，且 Tenderly dashboard 显示 Block Height = 20/20 → 块耗尽，**重建 vnet**（runbook §0），非追查代码。
- **预防**：彩排真签只走 rank-1（1 笔/1 块）；rank-2/3 仅看预演 Dialog（0 块）。**结论：不能把多笔打包进一个块**——EOA+MetaMask 每笔必各自出块（Tenderly auto-mine），真正原子打包需账户抽象（ERC-4337/EIP-7702），D-005 已否决 EIP-5792，72h 末期不引入。
