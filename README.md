# Position Guardian

DeFi 用户的个性化风险预警 + 一键链上避险 AI Agent。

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
