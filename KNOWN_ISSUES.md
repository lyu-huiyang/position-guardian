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

### 8-route `{ok,data}` envelope helper 未抽象
- **现象**：8 个 API route 各自手写统一响应封装，未提取公共 helper。
- **影响**：纯代码整洁度，无功能影响。
- **决策**：故意跳过（D 略），不在 demo 关键路径。

---

## 运维注意（非 bug，演示前务必处理）

### 免费 vnet 块配额（D-012）
- 免费 Tenderly Virtual TestNet ≈ 20 虚拟块；`testnet:setup` 吃 ~13 笔。
- 黄金路径 rank-1 = 1 块/次；约 7 块空闲后需**重建 vnet**（见 `docs/demo-runbook.md` §0）。

### MetaMask RPC 随 vnet 重建更新
- chain id 始终 7357，MetaMask 不会自动换 RPC；重建 vnet 后必须手动把 7357 网络的 RPC 改成新 Public RPC，否则旧 RPC 返回 400、交易发不出（T3.3 现场踩坑）。

### gas USD 为固定 25gwei 估算
- 预演 Dialog 的 gas USD 是 25gwei × ETH 价的估算（UI 已标注「估算」）；真实 gasUsed 来自模拟。fork 环境无法精确对齐真实 gas price，属预期口径（T2.5）。

---

## 演练中新发现（T3.6 期间追加）

### vnet 块耗尽的失败信号（2026-06-03 演练第 1 次观察）
- **复现**：彩排选了 rank-2（中性，3 笔）真签；setup 13 笔 + 前几次操作后 vnet 到 **20/20**，第 3 笔 `withdraw` 报 **`第 N 步失败：An internal error was received.`**（JSON-RPC -32603）。
- **本质**：非代码 bug，是 Tenderly 免费 vnet 块配额满后拒收新交易。UI 正确停在失败步、其余不发送（错误处理达标）。
- **辨认**：凡执行中途出现 `An internal error was received` / -32603，且 Tenderly dashboard 显示 Block Height = 20/20 → 块耗尽，**重建 vnet**（runbook §0），非追查代码。
- **预防**：彩排真签只走 rank-1（1 笔/1 块）；rank-2/3 仅看预演 Dialog（0 块）。**结论：不能把多笔打包进一个块**——EOA+MetaMask 每笔必各自出块（Tenderly auto-mine），真正原子打包需账户抽象（ERC-4337/EIP-7702），D-005 已否决 EIP-5792，72h 末期不引入。
