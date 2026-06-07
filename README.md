# Position Guardian

DeFi 用户的个性化风险预警 + 一键链上避险 AI Agent。

## 项目简介

**Position Guardian** 是面向 DeFi 用户的「个性化风险预警 + 一键链上避险」AI Agent。当 wstETH 脱锚、AAVE 挤兑、预言机偏离、Lido 验证者 slashing 等风险事件来临时，用户往往只有几分钟反应窗口，却要面对散落在 AAVE、Curve、Uniswap 等多协议的复杂仓位，根本不知道哪些受冲击、该如何避险。Position Guardian 以 **AI Agent × Blockchain** 的核心范式——**LLM 负责规划、代码负责执行、链上动作即证据**——在用户连接钱包后，异步为每个仓位、每类风险事件**预生成**「从稳健到激进」三档避险策略矩阵并缓存；事件触发时 5 秒内呈现个性化风险简报与策略，用户**一键签名、真实交易上链**完成避险。系统强调可信与安全：LLM 只给百分比、绝对金额由代码计算，签名前用 Tenderly 链上模拟、发现会失败的危险路径**主动拒签**，全程用户逐笔签名、**非托管、绝不代签**。

> 设计与决策见 `CLAUDE.md`、`docs/decisions.md`、`docs/superpowers/specs/`。任务进度见 `TASKS.md`。

## Quickstart

```bash
pnpm install
cp .env.example .env.local   # 填入 Tenderly / Anthropic / WalletConnect / 测试钱包
pnpm db:init                 # 初始化 SQLite
pnpm testnet:setup           # 在 Tenderly vnet 上构造测试钱包仓位（~$500K）
pnpm testnet:verify          # 校验仓位
pnpm dev                     # http://localhost:3000
```

## 连接 MetaMask（Tenderly Virtual TestNet）

本项目用 Tenderly fork mainnet，自定义 **chain id 7357**。在 MetaMask 手动添加网络：

- **Network name**: Tenderly Mainnet Fork
- **RPC URL**: `.env.local` 里 `NEXT_PUBLIC_TENDERLY_RPC_URL` 的值（Tenderly Public RPC）
- **Chain ID**: `7357`
- **Currency symbol**: `ETH`
- **Block explorer**（可选）: `TENDERLY_EXPLORER_URL`

导入测试钱包私钥（`TEST_WALLET_PRIVATE_KEY`，仅用于该 testnet），切到 7357 网络，页面即显示仓位。

## 关键命令

```bash
pnpm dev / build / lint / typecheck
pnpm verify:schemas      # 校验 data-contracts 示例
pnpm testnet:setup|verify
pnpm db:init|db:reset
```
