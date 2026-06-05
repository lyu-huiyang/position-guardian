# Tenderly API 参考

> 占位导航文档。可运行的参考实现见代码（已验证）：
> - Admin RPC 封装：`lib/chain/tenderly.ts`（`tenderly_setBalance` / `tenderly_setErc20Balance` / `tenderly_setStorageAt`，用 viem `rpcSchema` 强类型）。
> - 用法范例：`scripts/setup-testnet.ts`（mint 代币、构造仓位、预授权）。

要点（实测）：
- Public RPC 给前端/viem 读；Admin RPC 给 cheat 方法与 `tenderly_simulateBundle`。
- stETH 是 share-based，**不能** `setErc20Balance`，须经 Lido `submit{value}()` 铸造。
- chain id 自定义 **7357**（D-011）。
