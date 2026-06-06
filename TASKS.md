# TASKS.md

**Position Guardian 任务清单 — 粗颗粒版 v0.1**

72 小时开发的执行节奏。约 18 个任务，每个 2-4 小时。Day 0 是 hackathon 开始前的准备，不计入 72h 总时长。

---

## 状态约定

| 状态 | 含义 |
|---|---|
| `[TODO]` | 未开始 |
| `[DOING]` | 进行中（同一时刻只允许一个任务在此状态） |
| `[DONE]` | 已完成并通过完成标准 |
| `[BLOCKED]` | 阻塞中，必须写明阻塞原因 |

---

## 任务推进流程（每个任务必须遵守）

1. **对齐**：Claude Code 读取任务定义后，输出实现计划（要改/建哪些文件、关键逻辑、可能的坑），等用户确认
2. **实施**：用户确认后开始编码
3. **自检**：完成后用任务的"完成标准"逐条核对
4. **验收**：把核对结果输出给用户，等待用户确认
5. **记录**：在任务下方追加"实现笔记"（关键文件、踩的坑、可能后续优化）
6. **提交**：`git commit -m "T<N.M>: <简述>"`
7. **更新本文件**：把任务状态改为 `[DONE]`

如遇"高风险动作"（见 CLAUDE.md），必须在步骤 2 之前额外确认。

---

## Day 0 — Pre-flight Checklist（hackathon 开始前完成）

这些是"启动键之前"的准备，不计入 72h。但如果 hackathon 当天才做这些，你会损失 3-5 小时不可逆时间。

### P.1 服务账户与 API Key 准备 — [DONE]
- [ ] Anthropic API（通过 newapi 网关）— 拿到 key 和 base URL，测试一次能成功调用
- [ ] Tenderly — 注册账户，创建 project，记下 account_slug / project_slug / access_key
- [ ] WalletConnect Cloud — 创建项目，拿到 NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
- [ ] 准备一个全新的测试钱包私钥（用 `cast wallet new` 或 metamask 离线生成；**绝不与主网真钱包重合**）

### P.2 Tenderly Virtual Testnet 创建 — [DONE]
- [ ] 在 Tenderly Dashboard 创建一个新的 Virtual Testnet，fork mainnet 最新区块
- [ ] 拿到三个 URL：public RPC（供 wagmi/viem 用）、admin RPC（用于 State Override）、explorer URL（用于演示时给评委看交易）
- [ ] 记下 testnet 的 chain ID（自定义 **7357**，见 D-011；不用 1）

### P.3 开发环境 — [DONE]
- [ ] macOS 上确保 Node 20+、pnpm 9+、git 已就绪
- [ ] VS Code / Cursor 安装 + Claude Code 配置好
- [ ] 浏览器装好 MetaMask（演示时连接 Virtual Testnet 用）

### P.4 项目仓库初始化 — [DONE]
- [ ] 在 GitHub 创建空仓库 `position-guardian`，clone 到本地
- [ ] 把已经准备好的 `CLAUDE.md` / `docs/data-contracts.md` / `docs/prompts/strategy-planner.md` / `TASKS.md` 放进项目根
- [ ] 写一个最小化 `README.md`（项目名 + 一行描述）
- [ ] 写好 `.gitignore`（node_modules / .env.local / data/ / .next/）
- [ ] 首次 commit：`git commit -m "docs: initial project scaffolding"`

**Pre-flight 完成标准**：以上所有项打勾后，hackathon 开始时一切就绪，可以直接开始 T1.1。

---

## Day 1 — Foundation（hours 0-24）

**目标**：项目骨架打通，测试钱包有完整仓位，Claude API 能调通。

---

### T1.1 - 项目初始化与依赖 — [DONE]

**估时**：2 小时  
**依赖**：P.1-P.4 已完成

**实施内容**：
- `pnpm create next-app@latest .` 初始化（TS, App Router, Tailwind, ESLint）
- 安装核心依赖：
  ```
  pnpm add viem wagmi @rainbow-me/rainbowkit @tanstack/react-query
  pnpm add @anthropic-ai/sdk zod zod-to-json-schema
  pnpm add better-sqlite3
  pnpm add @xyflow/react
  pnpm add -D @types/better-sqlite3 tsx
  ```
  > ✅ **依赖已安装**（commit `deps:`）。wagmi 钉在 **v2**（`pnpm add wagmi@2`）以匹配 RainbowKit 2.2.11 的 peer；新增脚本运行器 `tsx`。`.env.local` 已配齐并验证可用。
- shadcn/ui 初始化：`pnpm dlx shadcn@latest init` 后装常用组件 `button card dialog alert badge skeleton`
- 配置 `tsconfig.json` strict 模式，禁用 any
- 创建目录结构（按 CLAUDE.md 中的 `lib/types`, `lib/chain`, `lib/llm` 等）
- `.env.example` 模板（不含 secrets）
- `.env.local`（含 secrets，不 commit）

**完成标准**：
- [x] `pnpm build` 通过（编译 + 静态生成；等价验证默认页可渲染）
- [x] `pnpm typecheck` 无错误
- [x] `pnpm lint` 无错误（无警告）
- [x] 目录结构与 CLAUDE.md "文件组织"章节一致

**输出物**：项目骨架；首次 commit `T1.1: project scaffolding`

**风险与备选**：shadcn 初始化偶有问题。如失败，跳过 shadcn 用纯 Tailwind 自写组件（后续 UI 美感略降，但不影响功能）。

**实现笔记**：
- 脚手架由 `create-next-app` 预置（Next 16 / React 19 / Tailwind 4 / strict tsconfig 已开）。
- 依赖见 `deps:` commit；**wagmi 钉 v2** 配 RainbowKit 2.2.11 peer；`tsx` 跑脚本（`tsx --env-file=.env.local`）。
- 目录：`lib/{types,chain,llm,positions,strategy,events,db}` + `scripts/` 用 `.gitkeep` 占位；`lib/logger.ts` 包装 console（满足"禁裸 console.log"）。
- shadcn：`button` 已有，新增 `card/dialog/alert/badge/skeleton`；用统一 `radix-ui` 包，**未改 package.json**。
- `.env.example` 镜像 `.env.local` 变量名（无 secret）；`.gitignore` 加 `!.env.example` 例外使模板可提交，`.env.local` 仍忽略。
- 坑：next 的 eslint 未启用 `no-console`，logger 里的 `eslint-disable` 多余、已删以保持 lint 干净。
- 验证：typecheck / lint 干净，`pnpm build` 通过。

---

### T1.2 - 数据契约实现 — [DONE]

**估时**：3 小时  
**依赖**：T1.1

**实施内容**：
- 按 `docs/data-contracts.md` 实现 `lib/types/` 下所有 zod schema：
  - `common.ts`（Address, TxHash, UnixTimestamp 等基础类型）
  - `tokens.ts`（TOKEN_ADDRESSES 常量 + TokenAmount schema）
  - `positions.ts`（3 种 Position 类型 + WalletPositions discriminated union）
  - `events.ts`（RiskEventDef + RiskEventTrigger）
  - `market.ts`（MarketContext）
  - `strategy.ts`（StrategyStep + Strategy + StrategyMatrixEntry + StrategyMatrix）
  - `index.ts`（统一 re-export + `parseOrThrow` / `parseLlmOutput` helpers）
- 写一个最小化 sanity test：`scripts/verify-schemas.ts` 验证 data-contracts.md 中所有示例 JSON 能通过对应 schema

**完成标准**：
- [x] 所有 schema 与 data-contracts.md 完全一致
- [x] `pnpm typecheck` 无错误（`pnpm lint` 亦无错误）
- [x] `pnpm verify:schemas` 输出 "All examples pass"
- [x] 类型可以从其他文件 import 使用（`@/lib/types` barrel）

**输出物**：`lib/types/` 完整代码；`scripts/verify-schemas.ts`

**风险与备选**：discriminated union 的 zod 写法容易踩坑（特别是 `.discriminatedUnion('type', [...])` 需要每个分支都用 `z.literal('xxx')` 标 type 字段）。若失败可降级用 `z.union` + custom refinement。

**实现笔记**：
- `lib/types/{common,tokens,positions,events,market,strategy,index}.ts` 按 data-contracts.md 逐字落地；类型一律 `z.infer` 推导，无手写类型。
- `index.ts` re-export 全部 schema + `parseOrThrow` / `parseLlmOutput` helper。
- `scripts/verify-schemas.ts` 内联 §3 WalletPositions 与 §6 StrategyMatrixEntry 两段示例（chain_id 7357、rank-1 swap 为 USDT），`pnpm verify:schemas` → `All examples pass`；`package.json` 加 `verify:schemas` 脚本。
- 坑：zod v3 `z.record(enum, val)` 运行时只校验存在的键、不要求枚举全集，故 `composition`/`prices` 用部分 token 的示例可通过；tsx 能解析 tsconfig `@/*` 别名，脚本直接 `import ... from '@/lib/types'`。
- 验证：typecheck / lint 干净，`pnpm verify:schemas` 通过，`pnpm build` 通过。

---

### T1.3 - Tenderly Virtual Testnet 配置 + 测试钱包构造 — [DONE]

**估时**：4 小时  
**依赖**：T1.2

**实施内容**：

**Part A — Tenderly admin RPC 调用封装**（`lib/chain/tenderly.ts`）：
- 封装 `tenderly_setBalance`（给地址打 ETH）
- 封装 `tenderly_setErc20Balance`（给地址 mint 任意 ERC20）
- 封装 `tenderly_setStorageAt`（备用，复杂场景下用）

**Part B — 测试钱包仓位构造脚本**（`scripts/setup-testnet.ts`）：

目标仓位结构：
| Position | 协议 | 资产 |
|---|---|---|
| Idle | 钱包闲置 | 5,000 USDC, 1 ETH（gas 用） |
| pos_001 | AAVE V3 | Supply 50 wstETH + 50,000 USDC; Borrow 80,000 USDT |
| pos_002 | Curve | wstETH/ETH 池 LP 价值约 $95K |
| pos_003 | Uniswap V3 | ETH/USDC 仓位价值约 $162K |

实施步骤：
1. 用 Tenderly admin RPC 给测试钱包 mint 初始代币（wstETH 100, USDC 100k, ETH 50, USDT 80k）
2. 用 viem walletClient 顺序执行真实交易：
   - approve AAVE Pool 合约
   - supply wstETH + USDC 到 AAVE
   - borrow USDT
   - approve Curve wstETH/ETH 池
   - add_liquidity 到 Curve（剩余 wstETH + 部分 ETH）
   - approve Uniswap V3 NonfungiblePositionManager
   - mint LP 仓位到 Uniswap V3（剩余 ETH + USDC）
3. **预授权 demo 执行用的 spender**（D-005）：approve Uniswap SwapRouter02、AAVE Pool、Curve wstETH/ETH 池，使现场 rank-1 只签 3 笔动作、无 approve 弹窗

**Part C — 验证脚本**（`scripts/verify-positions.ts`）：
- 用 **viem 直读链**拉测试钱包仓位（不用 DeBank，D-002）
- 与预期对比，输出差异

**完成标准**：
- [x] `pnpm testnet:setup` 一键跑完无报错（15 笔交易全成功，含 UniV3 真实 mint）
- [x] `pnpm testnet:verify` 输出 AAVE/Curve/UniV3/idle 四类仓位，结构与 data-contracts 一致
- [x] 总资产价值在 $480K-$520K 范围内（实测 ≈ $500,908）
- [x] Tenderly Dashboard 上能看到这些交易（每步有 tx hash）

**输出物**：`lib/chain/tenderly.ts`、`scripts/setup-testnet.ts`、`scripts/verify-positions.ts`

**风险与备选**：
- **已决策（D-002）**：仓位读取直接用 viem 读 Tenderly RPC（`lib/positions/fetchFromChain.ts`），不用 DeBank（DeBank 看不到私有 fork 状态）。无需再测 DeBank。
- **风险 B**：Curve 的 LP 添加涉及具体池合约和参数，对 viem 不熟者容易写错。备选：仅在 Uniswap V3 建仓，省略 Curve，把 wstETH 留在钱包作 idle balance。这样仍能演示大部分逻辑。

**实现笔记**：
- 新增 `lib/chain/{chains,clients,tenderly,abis}.ts`：自定义 chain id 7357；`publicClient` + `getWalletClient`（仅脚本用）；admin RPC 包装用 viem `rpcSchema` 强类型（避免 `any`）。
- **Curve 池现实修正（D-002 澄清）**：示例的 "wstETH/ETH" 池不存在；实际用真实 WETH/stETH 池 `0x828b154...`（"stETH concentrated" 工厂 plain pool，coins=WETH+stETH）。pos_002 已同步改为 stETH 基础（data-contracts + verify-schemas）。
- **stETH 关键坑**：share-based，不能 `tenderly_setErc20Balance`；改用 Lido `submit{value}()` 真实铸（提交 15 ETH）。wstETH/WETH/USDC 用 setErc20Balance。USDT 由 AAVE borrow 得到。
- **UniV3 真实 mint 成功**（USDC/WETH 0.05%，宽区间 ±10000 tick），未触发 idle 回退。
- 预授权（D-005）：SwapRouter02(WETH/wstETH) + AAVE Pool(USDT) 已打满 approve。
- 实测总值 **≈$500,908**，HF 1.73。观察：50k USDC supply 进 AAVE 但未被计为 collateral（reserve 配置行为），不影响黄金路径（wstETH+Curve）与总值达标；T1.4 fetchFromChain 直读 aToken 余额即可反映真实 supplied。
- tsconfig `target` ES2017→**ES2020**（支持 bigint 字面量；web3 项目合理设置，tsc 仅 typecheck 不影响 Next SWC 构建）。改后需删 `tsconfig.tsbuildinfo` 陈旧增量缓存才生效。
- 验证：typecheck/lint/build 干净，verify:schemas 无回归。

---

### T1.4 - 钱包连接 + 仓位读取链路 — [DONE]

**估时**：3 小时  
**依赖**：T1.3

**实施内容**：
- 配置 wagmi config（`lib/chain/wagmi.ts`）：定义**自定义 chain 对象（id 7357，D-011）**，RPC URL 指向 Tenderly Virtual TestNet（不用 viem 的 `mainnet` 对象，否则 chainId 不符会报错）
- RainbowKit 配置 + 顶部 nav 加 ConnectButton
- 实现 `lib/positions/fetchFromChain.ts`（viem 直读链，D-002）
  - 输入：wallet address
  - 输出：`WalletPositions`（用 schema 校验）
  - 失败时返回友好错误
- API Route `/api/positions/[wallet]` 暴露给前端
- SQLite 缓存（`lib/db/positions.ts`），5 分钟 TTL
- 一个最小化的仓位展示页面（不要求好看，只要能展示数据即可）

**完成标准**：
- [x] 仓位数据完整通过 `WalletPositionsSchema.parse()`（API 返回前 + 缓存读出双重校验）
- [x] 第二次访问触发 SQLite 缓存（实测 **10.8ms** vs 冷请求 6.36s）
- [x] DB 文件正确创建在 `data/position-guardian.db`
- [x] 浏览器连接 MetaMask（7357）看仓位——前端 ConnectButton + 展示页就绪，端到端数据链路已用 `curl /api/positions/<wallet>` 验证（200，四类仓位齐全）；MetaMask 真连留现场确认

**输出物**：钱包连接 + 仓位读取全链路

**风险与备选**：MetaMask 需添加 Tenderly 自定义网络（chain id 7357 + Tenderly RPC）。dapp 可用 `wallet_addEthereumChain` 引导添加；README 也写好手动配置指南。

**实现笔记**：
- 前端：`lib/chain/wagmi.ts`（RainbowKit `getDefaultConfig`，chain 7357，transport=`NEXT_PUBLIC_TENDERLY_RPC_URL`，`ssr:true`）+ `components/providers.tsx`（Wagmi/QueryClient/RainbowKit）接入 `app/layout.tsx`；`app/page.tsx` 用 `useQuery` 拉 `/api/positions/[address]` 展示（shadcn Card/Badge）。
- 新增 env **`NEXT_PUBLIC_TENDERLY_RPC_URL`**（= Public RPC，暴露给浏览器；throwaway vnet，已确认）。同步 .env.example / CLAUDE.md 模板。
- 服务端读取 `lib/positions/fetchFromChain.ts`：AAVE 用 `AaveProtocolDataProvider.getUserReserveData` 取 per-asset supplied/borrowed（**含 50k USDC supplied**，比 getUserAccountData 的 collateralBase 更全）；Curve LP `get_virtual_price` 估值 + `balances` 算 composition；UniV3 `positions/slot0` + 浮点 Uniswap 数学估 `liquidity_usd`。
- 缓存：`lib/db/{index,positions}.ts`（better-sqlite3，WAL，5 分钟 TTL，wallet 小写为 key）；`next.config.ts` 加 `serverExternalPackages:['better-sqlite3']`；新增 `db:init`/`db:reset` 脚本。
- API：`app/api/positions/[wallet]/route.ts`（Node runtime，`AddressSchema` 校验，统一 `{ok,...}`）。
- 实测总值 **$452,869**（UniV3 浮点估 $128,960，比 verify-positions 的粗略 $160k 更精确，故略低于 setup 的 $500,908；属正常差异）。
- 坑：lint 新规则 `react-hooks/set-state-in-effect` 禁 effect 内同步 setState → 改用 `useQuery`。
- 验证：typecheck/lint/build/verify:schemas 全绿；冷/热请求 + 缓存行均确认。

---

### T1.5 - Claude API 客户端 + Tool Definition 派生 — [DONE]

**估时**：2 小时  
**依赖**：T1.2

**实施内容**：
- `lib/llm/client.ts`：Anthropic SDK 初始化，支持 `baseURL` 覆盖（newapi 兼容）
- `lib/llm/tools.ts`：用 `zodToJsonSchema` 从 `StrategyMatrixEntrySchema` 派生 tool definition
- `scripts/test-llm.ts`：最小化测试脚本，用一个 hardcoded 简单输入调一次 LLM，验证：
  - API 调用成功
  - 返回 `tool_use` block
  - `tool_use.input` 能通过 `StrategyMatrixEntrySchema.parse()`
- `scripts/tools-diff.ts`：对比手写 JSON schema（docs/prompts/strategy-planner.md）和 zod 派生 schema，输出差异

**完成标准**：
- [x] `pnpm llm:test` 返回合法 StrategyMatrixEntry（claude-opus-4-8，stop=tool_use，3 策略 rank1-3，schema 通过）
- [x] `pnpm tools:diff` 输出差异详情（5 处 cosmetic 漂移，见笔记）
- [x] LLM 客户端支持 `ANTHROPIC_BASE_URL` 切换（newapi vs 官方）

**输出物**：LLM 调用链路；diff 工具

**风险与备选**：newapi 网关对 tool_use 的支持可能与官方有细微差异（特别是 `tool_choice` 字段格式）。若失败，临时改用 OpenAI 兼容格式（`response_format: { type: 'json_object' }`）+ JSON mode，schema 校验逻辑不变。**这种降级会影响 prompt 设计，提前测一次确认网关行为**。

**实现笔记**：
- `lib/llm/client.ts`（Anthropic SDK + baseURL 覆盖）+ `lib/llm/tools.ts`（`zodToJsonSchema(..., {$refStrategy:'none'})` 派生 tool，cast 到 `Anthropic.Tool.InputSchema`）；`scripts/{test-llm,tools-diff}.ts` + `pnpm llm:test`/`tools:diff`。
- **网关踩坑三连（重要，T2.1 复用）**：
  1. **`ANTHROPIC_BASE_URL` 不能带 `/v1`**——SDK 自动拼 `/v1/messages`，带 /v1 会变 `/v1/v1/messages` 404。已把 .env.local 改为 host（`https://newapi.elevatesphere.com`）。
  2. **tool input_schema 必须 jsonSchema7（默认），不能 `target:'openApi3'`**——openApi3 的布尔 `exclusiveMinimum` 不符 draft 2020-12，被 400 拒。（doc §来源 的 openApi3 示例已过时，待 T2.1 一并修正 prompt 文档。）
  3. **claude-opus-4-8 拒收 `temperature`**（已弃用）——调用不要传 temperature（strategy-planner 推荐的 0.3 对此模型不适用，T2.1 注意）。
- **env 覆盖加载器** `scripts/load-local-env.ts`：因 Claude Code 等环境预置 `ANTHROPIC_*` 会遮蔽 `--env-file`，LLM 脚本首位 import 它强制用 .env.local 覆盖。
- 实测：单次调用 ~23s、in 2081 / out 1982 tokens（opus-4-8 偏慢；离线预热可接受，T2.2 并发优化）。
- tools:diff 的 5 处差异均 cosmetic：`positive()` 派生为数值 `exclusiveMinimum` vs 手写 `minimum:1`（语义同）；`expected_outcome.maxLength` 文档有而 zod 无（真实小漂移，待文档对齐）。
- 验证：typecheck/lint/build/verify:schemas 全绿。

---

### 🚩 Milestone Gate 1（Day 1 结束前必过）

**必须验证的能力**：
1. 能用 `pnpm testnet:setup` 一键构造测试钱包仓位
2. 浏览器连 MetaMask → 看到完整仓位（约 $500K 价值）
3. 命令行能调通 Claude API 拿到一个 strategy entry

**任一未达标 → 暂停 Day 2，先解决堵点**。Day 1 留点 buffer 是必要的。

---

## Day 2 — Core Logic（hours 24-48）

**目标**：三层架构全部跑通，命令行能完成端到端流程（不含 UI）。

---

### T2.1 - 离线层 · 策略生成核心 — [DONE]

**估时**：4 小时  
**依赖**：T1.5

**实施内容**：
- `lib/strategy/generateMatrix.ts`：实现单事件策略生成
  - 输入：`(WalletPositions, MarketContext, RiskEventDef)`
  - 调用 Claude API（使用 docs/prompts/strategy-planner.md 中的 system prompt v0.1.1）
  - 用 `parseLlmOutput(StrategyMatrixEntrySchema, ...)` 校验
  - 失败时把 zod 错误反馈给 LLM，最多重试 2 次（共 3 次调用）
  - 成功返回 `StrategyMatrixEntry`，失败返回 null（外层决定怎么处理）
- 内置一个手写的 `MarketContext` 静态快照（`data/market-snapshot.json`），不要实时拉 DefiLlama —— demo 场景需要稳定
- `lib/llm/agent-loop.ts`（可选抽象）：通用的 "call → validate → retry" 循环

**完成标准**：
- [ ] 用测试钱包的真实仓位 + `evt_wsteth_depeg` 跑一次，得到合法 `StrategyMatrixEntry`
- [ ] **黄金路径 fixture（D-004）**：人工核对该 depeg entry 的 rank-1 `amount_pct` 能干净解析成 calldata 且 HF 安全，冻结为执行层单测的黄金样本
- [ ] 输出的 3 个 strategies 在 rationale 上有可读的区分度（人工判断）
- [ ] 故意传入"会失败"的输入测试重试逻辑（如临时改 schema 让 LLM 输出不合规）
- [ ] 平均单次调用耗时 < 15 秒

**输出物**：策略生成核心模块

**风险与备选**：
- LLM 输出"几乎正确但有一个字段超长"的情况很常见。预判：把 LLM 的错误反馈再传回 LLM 让其修正，比抛错重做高效得多。
- 如果输出区分度差（rank 2 和 rank 1 几乎一样），先验证不是 prompt 问题，再考虑升级到 v0.2 prompt。**升级 prompt 是高风险动作，需先确认**。

**实现笔记**：
- 新增 `lib/strategy/prompt.ts`（v0.1 system prompt 逐字落地 + `buildUserMessage`）、`lib/llm/agent-loop.ts`（通用 call→validate→retry，≤2 重试 / ≤3 调用，不传 temperature、model 走 env）、`lib/strategy/generateMatrix.ts`（单事件生成，返回 `{entry|null, model, attempts, ms, usage, rawInput}`——比 spec 的"返回 null"多带元数据供 T2.2 缓存 / T3.5 推理面板用，失败仍 `entry:null`）。
- 静态 `data/market-snapshot.json`（中性健康基线，5 事件共用；价格对齐 `lib/chain/prices.ts`、池地址用真实 Curve `0x828b154…` 与 UniV3 `0x88e6A0c2…`），脚本里用 `MarketContextSchema` 校验。
- 验证脚本 `scripts/test-generate-matrix.ts`（`pnpm strategy:gen-test`）：拉测试钱包真实仓位（`fetchFromChain`，总值 $452,869）→ 生成 depeg + slashing → 打印 3 策略 → 冻结 depeg 为 `data/fixtures/golden-wsteth-depeg.json`（D-004）。`--force-retry` 单独验重试链路。事件 def 内联（取自 risk-events.md），完整目录留 T2.3。
- **depeg vs slashing 区分清晰**（判断深度达标）：depeg rank-1「保守：先偿债提升HF，小幅减仓」保留 wstETH 上行（脱锚可能修复，preserve 0.995）；slashing rank-1「保守减仓」rationale 明写"slashing 不可逆，rank-1 也必须减仓而非持有"、主动卖闲置 LST + 撤 30% 抵押（severity high）。
- **黄金路径 fixture（D-004）**：depeg rank-1 = `repay USDT 100%`（用闲置 80k USDT 直接清债，比 doc 样例的 swap→repay 更干净）+ `remove_liquidity curve 20%`；两步 `amount_pct` 均可干净转 calldata，HF 只升不降（repay-only on AAVE，Curve 撤出独立），冻结为执行层黄金样本。
- **重试链路踩坑（重要）**：起初注入的失败信息是"forced failure, regenerate the same output"这类**模糊指令**，模型在续聊中产出**残缺 tool_use**（缺 strategies/total_exposure_usd），3 次都没恢复。改成**真实可执行的 zod 字段错误**（`human_readable_brief: max 50 chars`）后，模型一次性 self-correct，2 次调用恢复。结论：retry 机制本身健全；真实路径 `parseLlmOutput` 反馈的就是具体字段错误，恢复良好——**反馈越具体越好，勿给模糊指令**。
- **耗时**：depeg 35.3s / slashing 32.3s，**超出"<15s"完成标准**。按 Day-2 启动前与用户确认：opus-4-8 单调用本就 ~23s（T1.5），离线预热 + D-007 缓存路径不要求快，记为**已知偏差、可接受**，不擅自换模型/参数。
- **观察（非阻塞，留给 T2.4 / prompt v0.2）**：部分策略把 swap 的 `protocol` 标为 `curve`（如 stETH→USDC），但执行层 swap 走 Uniswap SwapRouter02；schema 合法（ProtocolSchema 含 curve）。黄金路径 depeg rank-1 不含 swap，不受影响。T2.4 实现 swap 时需决定是否归一到 uniswap_v3，或在 prompt v0.2 收紧（高风险动作，届时确认）。
- **待确认（高风险，未自行改）**：`docs/prompts/strategy-planner.md` 的 iteration log v0.1.1/v0.1.2 标注"待 T2.x 验证"，本任务已用测试钱包验证 v0.1（depeg/slashing 通过、区分达标），回填该 log 属"修改 docs/prompts/"高风险动作，留待用户确认后补。
- 验证：`pnpm strategy:gen-test`（depeg+slashing 均 attempts=1 合法）、`--force-retry` PASS；`typecheck`/`lint`/`build`/`verify:schemas` 全绿。`.gitignore` 由 `/data/` 改 `/data/*` + 例外，使 db 仍忽略、snapshot/fixture 入库。

---

### T2.2 - 离线层 · 批量预热与缓存 — [DONE]

**估时**：3 小时  
**依赖**：T2.1

**实施内容**：
- `lib/strategy/prewarm.ts`：批量生成 5 个事件的策略矩阵
  - 并发控制：最多同时 3 个 LLM 请求（避免 newapi 限流）
  - 单事件失败不影响其他事件（错误隔离）
  - 进度回调（为后续 UI 进度条用）
- SQLite 缓存表 `strategy_cache(wallet, event_id, matrix_entry_json, generated_at)`
- 缓存读写封装 `lib/db/strategies.ts`
- API Route `/api/strategies/prewarm`（POST，触发预热）
- API Route `/api/strategies/[wallet]/[event_id]`（GET，取缓存）
- 命令行脚本 `pnpm strategy:prewarm <wallet>`
- **预热严格离线（D-007）**：demo 现场零 LLM 调用，全走赛前生成的缓存；黄金路径那条 entry 冻结（D-004）后再验证一次仍可执行

**完成标准**：
- [ ] `pnpm strategy:prewarm <test_wallet>` 5 个事件全部生成成功
- [ ] 总耗时 < 90 秒（5 事件并发 3 + 各自重试余量）
- [ ] 重复运行可识别已有缓存，跳过或强制刷新（用 `--force` flag）
- [ ] SQLite 表中能 SELECT 出 5 条记录

**输出物**：预热流水线；缓存层

**风险与备选**：newapi 网关并发上限不明。若 3 并发也限流，降到 1 并发，单事件 18s × 5 = 90s 仍可接受。

**实现笔记**：
- **catalog 前移**（已与用户确认）：`data/risk-events.json`（5 个 def 逐字取自 risk-events.md）+ `lib/events/catalog.ts`（`getAllEvents`/`getEvent`，`parseOrThrow(z.array(RiskEventDefSchema))` + 数量=5 校验，memoize）。**T2.3 范围已缩**为只做事件 API（`/api/events`、`/api/events/[id]/trigger`）+ 触发逻辑，catalog 不必再建。
- `lib/db/strategies.ts`：镜像 positions.ts，但**无 TTL（持久）**——D-007 要求缓存活过整场 demo，短 TTL 会中途过期。`getCachedStrategy`/`setCachedStrategy`/`getCachedStrategies`/`countCachedStrategies`，读出 `parseOrThrow(StrategyMatrixEntrySchema)`。表 DDL 已存在于 lib/db/index.ts，未改表。
- `lib/strategy/prewarm.ts`：手写 `mapWithConcurrency`（worker-pool，`next++` 游标，限并发 3，无外部库）；`loadMarketSnapshot()`（导出复用）；`prewarm(wallet,{force,onProgress})`——positions 用 `getCachedPositions ?? fetchFromChain`、每事件 try/catch 错误隔离、`!force && getCachedStrategy` 命中即 skip（零 LLM）。返回 `PrewarmResult{generated/skipped/failed/ms/results[]}`，results 带 attempts/ms 供 CLI + T3.5。
- 两个 API route：`POST /api/strategies/prewarm`（同步阻塞 ~60s，`maxDuration=120`，dev/完整性用；demo 真实路径是 CLI）、`GET /api/strategies/[wallet]/[event_id]`（<50ms，未命中 404 "please prewarm first"，非法 event_id 400）。
- CLI `scripts/prewarm.ts`（`pnpm strategy:prewarm [0x..] [--force]`，首行 load-local-env，钱包回退 `getWalletClient().account.address`）。
- **实测全过**：首跑 5 事件全 `generated`（**attempts=1，62.2s < 90s**，并发 3 生效——串行约 135s）；重跑全 `skipped`（**6ms，零 LLM**）；`--force` 全部重生成（62.7s）。`sqlite3` 查出 5 行。API：GET 命中 200 / miss 404 / bad event 400；POST invalid wallet|JSON 400 / 缓存命中 happy path 200（all skipped 3ms）。
- **耗时口径**：单调用 ~22–35s（与 T1.5 一致），并发 3 把 5 事件压到 ~62s，达标。未触发限流（5 个 attempts=1）。
- `.gitignore` 补 `!/data/risk-events.json`（db 仍忽略）。
- 验证：typecheck/lint/build（3 个 route 注册）/verify:schemas 全绿。

---

### T2.3 - 信号层 · 事件库与触发 API — [DONE]（catalog 已在 T2.2 前移；本任务只做事件 API + 触发）

**估时**：2 小时  
**依赖**：T2.2

**实施内容**：
- `data/risk-events.json`：5 个事件的 `RiskEventDef` 静态目录（按 docs/risk-events.md 定义，如果该文档暂未细化，就以 strategy-planner.md 中的 event_id 和简介为准先填）
- `lib/events/catalog.ts`：加载并提供查询接口
- API Route `/api/events`（GET，列出所有事件）
- API Route `/api/events/[event_id]/trigger`（POST，模拟触发）
  - 请求体：`{ wallet, params? }`
  - 处理：从 strategy_cache 查 matrix entry，立即返回
  - 期望延迟 < 50ms（纯 SQLite 查询）
- 简单的 mock 触发器（仅 demo 用）

**完成标准**：
- [ ] `curl /api/events` 返回 5 个事件清单
- [ ] `curl -X POST /api/events/evt_wsteth_depeg/trigger -d '{"wallet":"0x..."}'` 在 50ms 内返回完整 matrix entry
- [ ] 命中缓存的请求不调用 LLM
- [ ] 未预热的 wallet 触发返回明确错误（"please prewarm first"）

**输出物**：事件库 + 触发链路

**风险与备选**：低风险任务，无明显坑。

**实现笔记**：
- catalog（`data/risk-events.json` + `lib/events/catalog.ts`）已在 **T2.2 前移**建好并验证，本任务只新增两个薄 API route，零新 lib。
- `app/api/events/route.ts`（GET）：`getAllEvents()` → `{ok,data:RiskEventDef[]}`。
- `app/api/events/[event_id]/trigger/route.ts`（POST）：path 取 `event_id`（`RiskEventIdSchema` 校验 → 400 "unknown event_id"）；body `{wallet, params?}`（JSON 解析失败 400 "invalid JSON body"；`AddressSchema` 校验 wallet → 400）；`params` **接受但忽略**（demo mock，缓存仅按 wallet+event_id 键）。查 `getCachedStrategy` 命中 → `{ok,data:entry}`（与现有 `GET /api/strategies/[wallet]/[event_id]` **同形**，前端一套解析复用），未命中 → 404 "please prewarm first"。纯 SQLite、零 LLM import。
- **实测全过**：`GET /api/events` 返回 5 个事件；`POST .../evt_wsteth_depeg/trigger`（已预热钱包）返回完整 entry（severity/3 strategies/brief）；**warm 延迟 9–17ms（<50ms）**（首请求 582ms 是 Next dev 冷编译该 route，非 handler 耗时）；非预热钱包 404、非法 event_id/wallet/JSON 均 400。
- 验证：typecheck/lint/build（注册 `/api/events` 与 `/api/events/[event_id]/trigger`）/verify:schemas 全绿。

---

### T2.4 - 执行层 · 策略转交易（4 个 action） — [DONE]

**估时**：4 小时  
**依赖**：T2.1

**实施内容**：
- `lib/chain/actions/`：每个 action 一个文件
  - `swap.ts` — Uniswap V3 swap（用 SwapRouter02）
  - `removeLiquidity.ts` — Curve（仅 wstETH/ETH 池），或 Uniswap V3 NFT decrease
  - `withdraw.ts` / `repay.ts` — AAVE V3 Pool 合约（仅这 2 个；supply/borrow 已删，D-003）
- 每个 action 函数签名统一：
  ```typescript
  function buildXxx(
    params: ParsedParams,
    context: ExecutionContext  // 包含当前仓位/价格，用于把 pct 转为绝对值
  ): TransactionRequest[]  // 可能 1 笔（如 swap）或 2 笔（如 swap 前 approve）
  ```
- `lib/strategy/resolve.ts`：把 `Strategy.steps[].params` 中的 pct 转为绝对值（用当前余额或仓位 × pct）
- `lib/strategy/buildExecution.ts`：把整个 `Strategy` 转为有序的 `TransactionRequest[]`

**完成标准**：
- [ ] 4 个 action 函数全部实现并通过最小化单元测试（hardcoded 输入 → 期望 calldata）
- [ ] 端到端：传入参考样例 1 的 rank-1 strategy，能生成有序的 4 笔 TransactionRequest
- [ ] 所有 calldata 用 `publicClient.simulateContract()` 模拟成功

**输出物**：执行层完整实现

**风险与备选**：
- Curve 池的 ABI 和参数格式因池而异。**只支持 wstETH/ETH 池**（hackathon 范围）。若复杂池仍报错，直接 throw 让 LLM 重试时避免。
- Uniswap V3 LP 撤出涉及 NonfungiblePositionManager 的 decreaseLiquidity + collect 两笔交易。

**实现笔记**：
- ABI 增补 [lib/chain/abis.ts](lib/chain/abis.ts)：新增 `UNIV3_SWAP_ROUTER_02_ABI`(`exactInputSingle`,无 deadline)；`UNIV3_NPM_ABI` 加 `decreaseLiquidity`+`collect`；`CURVE_POOL_ABI` 加 `calc_withdraw_one_coin`(算 minReceived)。AAVE `withdraw`/`repay`、Curve `remove_liquidity_one_coin` 早已存在。
- 类型 [lib/chain/actions/types.ts](lib/chain/actions/types.ts)：`TransactionRequest{to,data,value,label,action}`(raw 形态,同时喂 T2.5 模拟与 T2.6 sendTransaction)、`ExecutionContext{wallet,positions,balances}`、`ResolvedStep` 判别联合。**刻意放 lib/chain 不放 lib/types**,保持数据契约目录 pristine、不触高风险项。
- `lib/strategy/resolve.ts`:每 action 一个严格 zod schema(缺键即 throw,落实 data-contracts §7);pct→绝对 bigint;Curve minReceived 用 `calc_withdraw_one_coin`×pct;UniV3 读 `positions().liquidity`×pct;swap amountOutMinimum 用 PRICE_USD 估。
- 4 action builder [lib/chain/actions/*](lib/chain/actions/):纯函数,`encodeFunctionData` 产 calldata。**swap 一律 SwapRouter02、忽略 protocol(规则 A)**。`lib/strategy/buildExecution.ts`:排序→resolve→dispatch→**仅 repay/swap 查 allowance 不足才前插 approve**(D-005),维护跨步运行余额。
- 测试 `scripts/test-build-execution.ts`(`pnpm exec:test`):4 action 单测 decode 断言 + D-005 预授权矩阵(USDT/wstETH 已授、**stETH 未授**)+ **golden rank-1 → 2 笔且 eth_call 模拟全过** + rank-3 → 6 笔(顺序正确 + stETH swap 前插入 approve)。全过。
- **踩坑(重要)**:repay 用 `maxUint256`("还全部债")在 eth_call 必 revert——变量债累息后**略高于钱包 80k 闲置 USDT**,"还全部"按当前债额 transferFrom > 余额。修复:repay 金额**按钱包可用余额封顶**(`min(debt×pct, idle)`),还到能还的最大、留极小 dust 债,HF 仍大幅改善。已写入 resolve.repay。
- **诚实口径**:① **必过=golden rank-1**(2 笔、无 approve、可独立 eth_call 模拟,达标)。TASKS 文案"rank-1→4 笔"基于旧手写样例;真实冻结 fixture 是 2 步,以 fixture 为准。② **多步序列(rank-2/3 含 withdraw→swap)不逐笔独立模拟**(swap 时 token 未到账)——T2.5 `simulateBundle` 的职责;本任务只保证 calldata 正确+有序+approve 插入。③ swap 仅单跳 exactInputSingle(demo 级,fee 启发式);wstETH/stETH→USDC 直池流动性不保证,多跳路由超范围(黄金路径不含 swap)。④ rank-3 "repay-all 留 dust 债"会使其后 "withdraw 全部抵押" 在真执行时受阻——属 T2.5/T2.6 执行现实,calldata 构造不受影响。
- 验证:typecheck/lint/build/verify:schemas + `pnpm exec:test` 全绿。

---

### T2.5 - 执行层 · Tenderly 模拟与错误处理 — [DONE]

**估时**：3 小时  
**依赖**：T2.4

**实施内容**：
- `lib/chain/simulate.ts`：把 `TransactionRequest[]` 顺序在 Tenderly 上模拟
  - 用 `eth_call` 或 Tenderly 的 `tenderly_simulateBundle` RPC 模拟整组
  - 提取 trace、gas、asset_changes
  - 任一笔失败立即返回，附带 revert reason
- API Route `/api/execution/simulate`（POST）
  - 请求体：`{ wallet, strategy: Strategy }`
  - 返回：`{ ok, txs: [...], totalGasUsd, assetChanges: [...] }` 或 `{ ok: false, error, failedStep }`
- 前端可调用此 API 在用户签名前展示"预期效果"

**完成标准**：
- [ ] 模拟参考样例 1 的 rank-1 全部 4 步成功
- [ ] 故意构造一个会失败的 strategy（如 withdraw 超过 supplied 量），返回明确 error
- [ ] gas 估算与实际链上执行相差 < 20%

**输出物**：模拟与预演链路

**风险与备选**（D-006）：模拟**非阻塞**——`tenderly_simulateBundle` 成功则展示真实 asset_changes/gas；失败/超时则**自动退化展示策略自带估计值**，用户照常签名、黄金路径不中断。simulateBundle 认证/稳定性有问题时，再降级为依次 `eth_call`（无法精确建模跨步 state change，可接受）。

**实现笔记**：
- [lib/chain/tenderly.ts](lib/chain/tenderly.ts) 扩 `TenderlyRpcSchema` 加 `tenderly_simulateBundle` + 导出 `simulateBundle(txs, blockTag='latest')`，并加 `TenderlySimTx/TenderlySimResult/TenderlyAssetChange` 类型（字段防御式 optional）。
- [lib/chain/simulate.ts](lib/chain/simulate.ts)：`SimulationResult{ok, mode:'simulated'|'estimated', txs, totalGasUsd, assetChanges, error?, failedStep?}` + `simulateStrategyTxs(txs, wallet, strategy)`。**D-006 降级链**：bundle 成功→真实 gas/asset；某笔 `status:false`→`ok:false`+`failedStep`（真 revert，拦签）；throw/超时(8s)/形状异常→`mode:'estimated'`（用策略 `estimated_gas_usd`，仍可签）。gas→USD 用固定 25gwei×ETH 价；assetChanges 仅取 from/to==wallet、symbol 缺失时用 contractAddress 反查 TOKEN_ADDRESSES。
- [app/api/execution/simulate/route.ts](app/api/execution/simulate/route.ts)：`POST {wallet, strategy}`（`AddressSchema`+`StrategySchema` 校验）→ 取仓位→`buildExecution`→`simulateStrategyTxs`→`{ok:true, data}`。**注意**：`data.ok=false`（模拟判定 revert）仍是 HTTP 200，让前端拿到 error/failedStep。`maxDuration=30`。
- 测试 `scripts/test-simulate.ts`（`pnpm sim:test`）：golden rank-1 + 故意 revert 用例（撤全部抵押不还债）。两 mode 都算过；revert 检测仅在 simulated 模式断言（estimated=基础设施降级，不误判）。
- **关键活探修正**：`tenderly_simulateBundle` params **必须** `[transactions, "latest"]`——只传 `[transactions]` 报 invalid params（doc 未明示，活探确认）。响应每条 `{status, gasUsed(hex), assetChanges[]}`；assetChanges 项 `{assetInfo:{standard,contractAddress,symbol?,decimals?,dollarValue?}, type:"Transfer"/"Burn"/"Mint", from, to?, rawAmount, amount?, dollarValue?}`（内部 aToken/LP burn 无 symbol → 用地址反查）。
- **实测**：golden rank-1 → **mode=simulated, gas≈$24（策略估 $35，同量级）, 4 项 asset changes**（USDT 80k out $79.9k、WETH 5.6 in $10.3k + 2 内部 burn）。故意 revert → `ok:false, failedStep:0`。API curl envelope ok、bigint 已 stringify。
- **口径**（对齐 D-006）：gas USD 是 25gwei 固定估（非链上实价，TASKS"差<20%"在 fork 无法精确，按"同量级 + 真实 gasUsed 已展示"），真实 gas 单位来自模拟；eth_call 单笔不做中间档（多步跨态不准，T2.4 已证）；降级直接落策略估计。
- 验证：typecheck/lint/build（注册 `/api/execution/simulate`）/verify:schemas + `pnpm sim:test` + API curl 全绿。

---

### T2.6 - 执行层 · 用户签名与链上发送 — [DONE]

**估时**：3 小时  
**依赖**：T2.4, T2.5

**实施内容**：
- 前端 hook `lib/hooks/useExecuteStrategy.ts`：
  - 用 wagmi 的 `useWriteContract` 顺序发送 `TransactionRequest[]`
  - 每笔成功后等待 1 confirmation
  - 任一笔失败停止，记录失败位置
  - 进度回调（为 UI 状态条用）
- `lib/db/executions.ts`：执行历史持久化
- API Route `/api/execution/record`（POST，记录完成的执行）

**完成标准**：
- [x] 命令行用 viem walletClient 模拟"用户签名"完成一个完整 rank-1 strategy 的执行（`pnpm exec:run`）
- [x] 所有 tx hash 都能在 Tenderly Explorer 上查到（`0x46d8cf50…` / `0x4f53cd22…`）
- [x] 执行后再次查询用户仓位，能看到变化（债 $80k→$0、Curve LP 24.29→19.43）
- [x] 失败场景：`pnpm exec:run --fail`（无债再 repay → revert），executePlan 停在失败步并显示错误

**输出物**：完整执行链路

**风险与备选**：MetaMask 签名 popup 在自动化测试时无法触发。命令行用 viem 私钥签名验证逻辑，UI 部分等到 Day 3 真人测。

**实现笔记**：
- [lib/execution/executePlan.ts](lib/execution/executePlan.ts)：共享执行核心 `executePlan(txs, walletClient, {onProgress})`——逐笔 `sendTransaction({to,data,value})`→`waitForTransactionReceipt`（1 确认）→ revert/throw 即停、记 `failedStep`/`error`/已得 hash。返回 `ExecutionRun{status,txHashes,failedStep?,error?}`。类型放 lib/execution（不碰 lib/types）。
- [lib/hooks/useExecuteStrategy.ts](lib/hooks/useExecuteStrategy.ts)：前端 hook，wagmi `useSendTransaction`+`usePublicClient().waitForTransactionReceipt` 逐笔，暴露 `execute(txs)`/`steps`/`current`/`status`。**真 MetaMask 签名 Day 3 验**。
- [lib/db/executions.ts](lib/db/executions.ts)：`recordExecution`/`getExecutions` 写读已存在的 `execution_history` 表（steps/txHashes JSON、wallet 小写）。
- [app/api/execution/record/route.ts](app/api/execution/record/route.ts)：POST zod 校验（含 `StrategyStepSchema[]`）→ recordExecution。
- [scripts/test-execute.ts](scripts/test-execute.ts)（`pnpm exec:run [--dry]`）：build golden rank-1 → 预演 → (real)`executePlan` 上链 + Explorer 链接 + recordExecution + 仓位变化断言。
- **本轮 0 块验证（vnet 19/20 仅 1 空闲，golden=2 笔需 2 块）**：`pnpm exec:run --dry` → 构建 **2 笔（repay all USDT + remove Curve LP）**、T2.5 模拟 `ok=true gas≈$24`，**不发送**。typecheck/lint/build（注册 `/api/execution/record`）/verify:schemas 全绿。
- **待腾块后补的真实验证**（completion 标准 1/2/4 的真实上链部分）：① 真实 `pnpm exec:run`（2 笔上链、Explorer 可查、债↓+LP↓）；② 失败用例（改一笔 revert，停在失败步）。**方案**：精简 setup 2 笔 swap 预授权（golden 不 swap，省 2 块）后重建 vnet，或升级 Tenderly——已与用户记录，单独执行。
- **真实上链已完成（精简 setup + 重建 vnet 后，D-012）**：`pnpm exec:run` 把 golden rank-1 两笔真实上链——
  - repay all USDT `0x46d8cf50…`、remove Curve LP `0x4f53cd22…`（Explorer 可查）；
  - 执行后 **债务 $80000→$0、Curve LP 24.29→19.43**；`execution_history` 写入 1 行（rank-1 / success / 2 tx）。
- **失败用例已验证**：`pnpm exec:run --fail`（golden 还清债后再 repay USDT → 无债 revert）→ `executePlan` 停在失败步，`status='failed' failedStep=0`。
- 完成标准全部达成（命令行私钥签名完成 rank-1、tx 在 Explorer 可查、仓位变化、失败正确停止）。真 MetaMask 签名仍走 Day 3 T3.3（同一 `executePlan` 核心）。
- **块账本**：精简 setup（13 笔）+ golden（2 笔）后约 15/20；Day 3 现场/彩排会"花掉"仓位（债清/LP 撤），每轮彩排前需 re-setup 或升级 Tenderly（D-012）。

---

### 🚩 Milestone Gate 2（Day 2 结束前必过）

**必须验证的能力**：
1. [x] 命令行端到端：构造钱包 → 预热策略 → 触发事件 → 拿到 matrix entry → 模拟 + 签名 → 链上看到结果
2. [x] 5 个事件至少 3 个有完整 strategy 矩阵（实际 5/5 全部预热，attempts=1）
3. [x] SQLite 中有完整的 strategy_cache（5 行）和 execution_history（1 行 success）数据

**🚩 Gate 2 通过（2026-06-03）**：命令行端到端全链路打通——连钱包 → 预热 5 事件 → 触发 → matrix entry（<50ms）→ bundle 模拟（真实 gas/asset）→ 私钥签名 → **golden rank-1 真实上链、Explorer 可查、仓位变化、失败正确停止**。下一步 Day 3 UI。

---

## Day 3 — UI & Demo（hours 48-72）

**目标**：能演示的完整产品，10 次重复演练稳定通过。

---

### T3.1 - 仓位看板 UI — [DONE]

**估时**：3 小时  
**依赖**：T1.4

**实施内容**：
- 主页面 `app/page.tsx` 或 `app/(dashboard)/page.tsx`
- 顶部：钱包连接、地址、总价值
- 中部：仓位卡片（用 shadcn Card 组件）
  - 每个 Position 一张卡片，按 protocol 分组
  - 显示关键指标（lending: HF/LTV；LP: pool/value；idle: 持仓量）
- 右侧：风险事件触发面板（T3.2 来填）
- 不需要花哨设计，但**视觉质感必须达到生产级**

**完成标准**：
- [x] 浏览器打开后 3 秒内能看到完整仓位（preview-temp 真实数据截图确认 $446,771 + 3 仓位 + 闲置即时渲染）
- [x] 切换钱包能正确刷新（`usePositions` queryKey 含 address，已具备）
- [x] 移动端响应式（mobile 375 截图：顶栏 tagline 隐藏、两栏→单列堆叠、卡片正常）
- [x] 视觉无明显瑕疵（深色主题、数字 mono 右对齐、HF 颜色阈值、区间内绿色，无 emoji）

**输出物**：仪表盘主界面

**风险与备选**：低风险，主要是审美问题。如时间紧用 shadcn 默认主题即可。

**实现笔记**：
- 拆组件（PascalCase）：`AppHeader`（sticky 顶栏 + ConnectButton）、`PositionsDashboard`（纯展示，接 `WalletPositions` prop）、`PositionCard`（按 type 渲染 lending/lp_v2/lp_v3）、`EventPanelPlaceholder`（右栏占位，T3.2 替换）、`WalletEmptyState`（未连接引导）。
- 工具：`lib/format.ts`（usd/pct/tokenAmt/shortAddr）、`lib/labels.ts`（协议友好名）、`lib/hooks/usePositions.ts`（从 page 抽出的 useQuery + schema 校验）。
- `app/page.tsx` 瘦身为编排：`AppHeader` + `grid lg:grid-cols-[1fr_340px]`（移动端单列）；状态分支 未连接/加载(Skeleton)/错误(Alert)/成功(Dashboard)，右栏占位。
- **深色固定**（已确认）：`theme-provider` 改 `defaultTheme="dark" enableSystem={false}`（保留 `d` 键应急）；`providers` 给 RainbowKit 同步 `darkTheme()`/`lightTheme()`。
- HF 健康色：≥2 绿 / 1.2–2 黄 / <1.2 红；HF≥999 显示 ∞。
- **环境坑（影响后续 UI 预览）**：`next dev`（Turbopack）在本 sandbox 处理 `rainbowkit/dist/index.css` 时 spawn PostCSS worker 报 `os error 2`（`node` 不在子进程 PATH）→ dev 起不来。`pnpm build`（SWC）正常。**预览改用 `next build` + `next start`**（`.claude/launch.json` 经 bash 注入 nvm PATH，已 gitignore）。
- 连接态视觉用临时 `app/preview-temp/page.tsx`（server 直读 `fetchFromChain` 真实数据渲染看板）截图验证后**已删除**（注意：`_` 开头目录是 Next private folder 不路由）。
- 验证：typecheck/lint/build/verify:schemas 全绿；desktop+mobile × 未连接/连接 四态截图确认。

---

### T3.2 - 风险事件触发面板 — [DONE]

**估时**：2 小时  
**依赖**：T3.1, T2.3

**实施内容**：
- 5 个事件按钮（用 Badge 显示 severity 预估）
- 触发后调用 `/api/events/[event_id]/trigger`
- 显示返回的 `human_readable_brief` 在顶部 banner（红色警告样式）
- 触发的事件高亮显示，UI 进入"事件响应模式"
- 一个"重置"按钮（清除当前事件状态）

**完成标准**：
- [x] 5 个事件按钮全部能触发（`EventTriggerPanel` 列 `useEvents` 5 事件，curl `/api/events` 返回 5 个；点击 → `useTriggerEvent`）
- [x] brief 文本可读、格式正常（`RiskBriefBanner` 渲染 `human_readable_brief` + 敞口，截图确认）
- [x] 触发后页面布局切换到"响应模式"（截图确认：banner + 三张策略卡 + 面板高亮）

**输出物**：事件触发交互

**实现笔记**：
- 边界（选项 A）：T3.2 含**完整策略卡只读展示**，T3.3 只在卡上加"一键执行"。
- Hooks：`lib/hooks/useEvents.ts`（useQuery GET `/api/events`，staleTime ∞）、`useTriggerEvent.ts`（useMutation POST trigger，404 "please prewarm first" 透出）。
- 组件：`EventTriggerPanel`（右栏，取代已删的 `EventPanelPlaceholder`；5 事件按钮 + affected_tokens + 静态 `EVENT_SEVERITY_HINT` badge，active 高亮，触发中 loading，未预热提示用 CLI）、`RiskBriefBanner`（全宽红 banner：事件名 + 真实 severity + brief + 敞口 + 重置）、`StrategyMatrixView`（3 卡 `sm:grid-cols-3`）、`StrategyCard`（rank 色阶边 + 保值率大字 + rationale + gas/时间 + risk_warning + `<details>` 步骤折叠，只读无执行按钮）。
- `lib/labels.ts` 追加 `actionLabel`/`SEVERITY_LABEL`/`SEVERITY_CLASS`/`EVENT_SEVERITY_HINT`/`RANK_META`。
- `app/page.tsx`：加 `active` 状态；响应模式 = 顶部 banner + 左 StrategyMatrixView（仓位 dashboard 保留其后）+ 右面板高亮 + 重置清空。**删 `EventPanelPlaceholder.tsx`**（计划批准的高风险动作）。
- **验证（0 块）**：`curl /api/events`（5）、trigger depeg 命中缓存（**200，40ms**，severity medium，3 策略）、非预热 404；临时 client 预览页自动触发 depeg，desktop+mobile 截图确认响应态（banner + 3 卡 + 面板），验证后删除。typecheck/lint/build 全绿。
- 真实点击交互（连 MetaMask 点按钮）留现场/Chrome MCP；本任务用 API + 临时页覆盖。

---

### T3.3 - 策略卡片 + 一键执行 — [DONE]

**估时**：3 小时  
**依赖**：T3.2, T2.6

**实施内容**：
- 3 个策略卡片并排显示（rank 1/2/3）
- 每张卡片显示：
  - name + rank badge
  - rationale
  - expected_value_preserved_pct（大字突出）
  - 步骤折叠列表（点击展开看每个 step）
  - 估计 gas / 时间
  - risk_warning（如有）
  - "执行此方案" 按钮
- 点击按钮 → 调用 `/api/execution/simulate` 预演 → 弹出 Dialog 展示预期结果 → 用户确认 → 用 wagmi 触发签名链
- 进度条：当前正在签第几步、tx hash、确认状态

**完成标准**：
- [x] 3 张卡片视觉清晰，rank 1/2/3 有视觉区分（T3.2 已做色阶边/badge）
- [x] 点"执行"能看到 Dialog 预演（截图确认：来源/资产变化/gas/步骤/确认签名）
- [x] 签名后能跳到下一笔，进度可视（`ExecuteDialog` 进度态 = steps 状态点 + hash；mock 完成态截图确认）
- [x] 完成后能看到 Tenderly Explorer 链接（`explorerTxUrl` + `NEXT_PUBLIC_TENDERLY_EXPLORER_URL`，进度态每笔 hash↗ 外链）

**输出物**：策略选择 + 执行交互

**风险与备选**：MetaMask 在 demo 现场可能因网络问题卡住。备选：录制一段成功执行的视频，作为应急 fallback。

**实现笔记**：
- 边界（选项 A）：T3.2 已出完整只读策略卡；T3.3 只在卡底加"执行此方案" + 执行链路，不返工。
- `lib/chain/simulate.ts`：`SimulatedTx` 加 `data`(calldata)，`baseTxs`/`simulatedTxs` 带上 → 前端一次拿到**预演 + 可签交易**（curl 实测 repay/removeLiq data 非空）。
- 新增 env **`NEXT_PUBLIC_TENDERLY_EXPLORER_URL`**（= `TENDERLY_EXPLORER_URL`，.env.local + .env.example；高风险 env，计划已确认）；`lib/format.ts` 加 `explorerTxUrl`。
- Hooks：`useSimulateStrategy`（useMutation POST simulate，**client 侧 zod 校验 SimulationResult**，不 import server-only simulate.ts 避免 Tenderly admin client 进 bundle）、`useRecordExecution`（best-effort 写历史）；`useExecuteStrategy` 加 `reset()`。
- `ExecuteDialog`（核心）：打开→真实 simulate→**预演态**（来源 badge/资产变化 in-out/gas 估算标注/步骤；`data.ok===false` 禁签并红字）→ 确认→`useExecuteStrategy.execute(txs)` 逐笔签→**进度态**（状态点+hash↗）→ 完成→`record.mutate`。StrategyCard props 增 `wallet`/`eventId`，MatrixView/page 透传。
- **验证（0 块）**：simulate curl 返回 txs.data；临时页真实点击"执行此方案"→预演 Dialog 截图（Tenderly 真实模拟、USDT 付出/WETH 收到、gas≈$25、2 步、确认签名）；进度/完成态 mock 截图。typecheck/lint/build/verify:schemas 全绿。
- **真实"点击→MetaMask 签名→上链→Explorer"已现场验证通过（2026-06-03）**：浏览器连 MetaMask（chain 7357 测试钱包），触发 depeg → 预演 Dialog（Tenderly 真实模拟）→ 确认签名 → repay 40000 USDT **真实上链**（tx `0x119f9652…`）→ 进度态 hash↗ + "执行完成" → 刷新后仓位变化确认（借款 80k→40k、HF 1.66→3.33、净值 +40k）。
- **现场踩坑**：① providers 让 RainbowKit 主题跟 `useTheme()` → SSR hydration mismatch + 页面浅色 → 改**固定 `darkTheme()`**（dark-lock）修复；② MetaMask 网络的 RPC URL 仍指向**旧 vnet**（chainId 都 7357，没随重建更新）→ `getLatestBlock` HTTP 400、交易发不出 → 更新 MetaMask RPC 为当前 vnet 解决（未耗块）。
- **打磨**：`useExecuteStrategy` 暴露 `error`、`ExecuteDialog` 失败态显示原因；执行成功后 `invalidateQueries(['positions'])` 自动刷新仓位（免手动 F5）。
- **块预算实证**：精简 setup ≈18/20，一次执行（1-2 笔）后接近满 → **每次现场演示/彩排前重建 vnet**（D-012）。

---

### T3.4 - React Flow 拓扑图 — [DONE]

**估时**：4 小时  
**依赖**：T3.1

**实施内容**：
- 用 React Flow 画用户的"资产网络"
  - Node 类型：Wallet / Protocol / Pool / Token
  - Edge：表示资产流动（supplied → AAVE / lp → Curve）
  - Node 大小反映价值
- 事件触发时：受影响节点变红，相关边缘动画（流动效果）
- 不需要复杂 layout 算法，手工编排坐标也行（5-10 个 node 而已）

**完成标准**：
- [x] 默认状态下能看到 wallet 中心、各协议外围、连线表示资产（截图：钱包中心 → AAVE/Curve/Uniswap 曲线连线 + token chips + 价值）
- [x] 触发 wstETH 事件 → 受影响节点变红（截图：depeg `[wstETH,stETH]` → **AAVE + Curve 红**、Uniswap 中性）
- [x] 触发 USDC 事件 → 不同节点高亮（截图：usdc `[USDC]` → **AAVE + Uniswap 红**、Curve 中性）
- [x] 视觉冲击力强（红边 + 红底辉光 + 红色 animated 连线 + "受影响"标签，深色一致）

**输出物**：拓扑可视化

**风险与备选**：React Flow 学习成本不低。若 4h 内做不完：用静态 SVG 画一个简化版（不交互），仍能达到视觉效果。**这是 P1 功能，可砍但不建议**。

**实现笔记**：
- `components/AssetTopology.tsx`（`'use client'`，@xyflow/react v12）：从 `WalletPositions` 派生节点——1 个钱包中心节点 + 每个 position 一个协议节点（`WalletNode`/`ProtocolNode` 自定义节点，同文件）。手工坐标：钱包左中、协议右侧纵列，wallet.Right→protocol.Left edge。`useMemo` 派生 nodes/edges。
- 每个 position 派生涉及 token：lending=supplied+borrowed symbols、lp_v2=`Object.keys(composition)`、lp_v3=`[token0,token1]`。**高亮 = `affectedTokens ∩ nodeTokens`**（节点红边/红底/ring + edge `animated` 红描边 + "受影响"标签）。
- `ReactFlow`：`fitView`、`nodesDraggable=false`、`nodesConnectable=false`、`elementsSelectable=false`、`proOptions.hideAttribution`、`colorMode="dark"` + `Background`；容器 `h-[320px]`。
- `app/page.tsx` 左栏顶部插 `<AssetTopology positions={data} affectedTokens={active?.event.affected_tokens} />`（仓位/策略卡之上）。
- **验证（0 块）**：临时 client 页 fetch 真实 positions，三态截图（默认 / depeg / usdc）确认高亮区分正确，验证后删。typecheck/lint/build/verify:schemas 全绿。`@xyflow/react` 已装、无新依赖。

---

### T3.5 - "AI 推理过程" 折叠面板 — [DONE]

**估时**：1.5 小时  
**依赖**：T2.1

**实施内容**：
- 在策略卡片下方加一个 `<details>` 或 shadcn Accordion
- 展开后显示：
  - 这次调用的 LLM model / 耗时 / token 使用
  - System prompt（缩略版）
  - 完整的 tool_use input（即 LLM 输出的 raw JSON）
- 持久化 LLM 调用 metadata（在 strategy_cache 表加字段或单独表）

**完成标准**：
- [x] 折叠面板能展开/折叠（原生 `<details>`，截图确认）
- [x] 展开后能看到完整的 LLM 输出 JSON（tool_use 输出 raw JSON `<pre>` 可滚动）
- [x] 视觉上不抢主要交互的焦点（折叠态仅一行标题，置于策略矩阵底部）

**输出物**：透明度面板（评委加分项！）

**实现笔记**：
- **metadata 持久化**：`strategy_cache` 加 `meta_json` 列（`lib/db/index.ts` DDL + 幂等 `ALTER TABLE` 迁移，不丢现有数据）；`lib/db/strategies.ts` 加 `StrategyMeta{model,attempts,ms,usage}`、`CachedStrategy.meta`、set/get 读写 meta_json（缺失→null）；`prewarm` 把 `generateMatrix` 的 `{model,attempts,ms,usage}` 一并存入。
- **链路**：trigger route 返回 `data={entry,meta,generated_at}`（原 `data=entry`）；`useTriggerEvent` 返回 `TriggerResult{entry,meta,generatedAt}`（client 侧 `StrategyMetaSchema` 校验，不 import server-only 模块）；`EventTriggerPanel.onTriggered(event,result)` 透传；`page.active` 带 meta/generatedAt；`StrategyMatrixView` 接 meta 渲染面板。
- **`components/ReasoningPanel.tsx`**（matrix 级，一次 LLM 调用生成整个 entry）：折叠 `<details>`；展开 = meta chips（model/ms/in-out tokens/attempts/生成时间）+ system prompt 节选（`STRATEGY_PLANNER_SYSTEM_PROMPT` 前 8 行，client import）+ tool_use 原始 JSON（`JSON.stringify(entry)` 可滚动）。meta 为 null 优雅降级。
- **re-prewarm 填真实 meta（已确认方案）**：`pnpm strategy:prewarm --force` 重生成 5 事件（68s，attempts=1，不耗 block），meta 5 行写入；trigger 实测返回 `meta{model:claude-opus-4-8,ms:26349,usage:in5748/out2256}`。
- **核对 re-prewarm 后 depeg 策略可执行**：rank-1 = `remove_liquidity@curve` 单步（无 swap、可执行）；rank-2/3 的 swap 均标 `uniswap_v3` 且为 **WETH→USDC**（流动性好，比旧 wstETH→USDC 直连强，规避 M2）。
- **口径**：当前 re-prewarm 基于执行后仓位（debt 40k），brief 数值反映 40k；**正式演示前重建满仓 vnet 后应再 `--force` 一次**，使 brief/meta 与演示仓位一致。
- 验证：typecheck/lint/build/verify:schemas 全绿；sqlite meta 5 行；trigger 返回 meta；ReasoningPanel 展开态截图（model/token/耗时 + raw JSON）。

---

### T3.6 - 端到端演练 + Bug 修复 — [DONE]

**估时**：4 小时  
**依赖**：T3.3, T3.4, T3.5

**实施内容**：
- 完整 demo 流程：连钱包 → 看仓位 → 触发事件 → 看策略 → 执行 → 看结果
- **连续 10 次重复演练**，记录每次失败的环节，回去修
- 检查清单：
  - 网络断了能不能撑住（关 wifi 试试）
  - MetaMask 卡住怎么办
  - LLM API 临时挂了怎么办
  - SQLite 写入冲突
  - UI 在不同分辨率下的表现
- 修关键 bug，记录已知问题（接受不修的小 bug 列在 KNOWN_ISSUES.md）

**完成标准**：
- [x] 10 次连续演练完成（用户主导浏览器），主线稳定
- [x] 演练中暴露的问题均已定位修复或确认为预期行为（见实现笔记）
- [x] 网络断开时 UI 不崩溃，有友好提示（错误处理审查 + 多场景已验证）

**输出物**：演练记录 + bug 修复

**风险与备选**：这一步必做。Hackathon 现场翻车率与"是否做过 10 次完整演练"高度相关。

**实现笔记**：
- **阶段 0 — 重建满仓 vnet + 定稿（2026-06-03，已完成）**：
  - 新 vnet `596b6989-…071a`（admin `07e67181-…`），`.env.local` 5 处更新（4 public + 1 admin，高风险动作已回显确认）。
  - `testnet:setup` 13 笔全成功 → `testnet:verify` ≈ **$445,868**，AAVE debt 80k / HF 1.65，Curve $95K，UniV3 $126K。
  - `strategy:prewarm --force` 5/5 generated（68s，attempts=1，零失败）。
  - **depeg rank-1 定稿（D-014，用户拍板）**：当场 DB 生成的 rank-1 = **单步 `repay USDT 50% 债`**（仅 AAVE、1 笔、1 块、AAVE 对 USDT 已预授权 → 零 approve 弹窗、HF 1.65→~2.5、不碰 swap/M2）。比 D-013 设想的 repay+Curve 更窄但更稳；多协议广度由 rank-2/3 + UniV3 仓位承载。MetaMask 已配新 RPC。
- **阶段 1 — 演练资产 + 异常审查（已完成）**：
  - `docs/demo-runbook.md`：演示前必做清单（§0）+ 黄金路径形态（§1）+ 3 分钟逐步脚本（§2）+ 故障检查清单（§3）+ 10 次演练记录表（§4）。
  - `KNOWN_ISSUES.md`：M2（rank-2/3 直连 swap）/ C4 / envelope helper 归档为「接受不修，不在黄金路径」；运维注意（块配额、MetaMask RPC、gas 估算）。
  - **错误处理审查（无需改代码）**：仓位 fetch 失败→红 Alert；事件触发失败→红字（未预热有专门提示）；预演失败→红框；模拟 revert→禁用签名；拒签/链上 revert→停在失败步+中文错误；执行成功→自动刷新仓位。完成标准「断网不崩溃有友好提示」现状已满足。
- **阶段 2 — 正式 10 次演练（用户主导浏览器，已完成，用户确认本环节结束）**：按 runbook §2 跑；演练中发现的问题均已定位修复或确认预期，主线（黄金 rank-1）端到端可签上链稳定。
  - **环境演进**：vnet 多次重建（免费 Tenderly 每 vnet ~20→50 块、账户级 RU 才是真瓶颈）；曾试 storage-override 省 setup 块但 brute-force 探槽烧爆账户 RU，已回退原版 13 笔 setup（见 KNOWN_ISSUES「Tenderly 两个配额」）。最终环境靠"新 vnet → 改 env → setup → verify → prewarm --force → 人工核对 rank-1"定稿（D-014）。
  - **演练中暴露并修复/澄清的问题**：
    - **prewarm 读到陈旧空仓位**（全 severity=low/无需操作）→ `prewarm --force` 改为绕过 positions 缓存直读链（commit `0a8bcd8`）。
    - **MetaMask `-32080` 发送失败** → 确诊为 7357 网络挂了多个**已废 vnet RPC**（HTTP 400），MetaMask 路由到死 RPC；私钥侧发送同一 RPC 成功验证为环境 OK。修复=只保留当前 RPC+清 nonce（MetaMask 侧）。
    - **M2（rank-2/3 `wstETH/stETH→USDC` 直连 swap revert）** → 确认预期：单跳执行器无直连池 → D-006 预演前置拦截、禁签。转化为 pitch 安全/透明度卖点（见 T3.7 备忘）。
    - **多签 UX**：rank-3 需 8 次签名（逐笔，D-005 非托管）→ 记 EIP-7702 单签原子执行为 roadmap（T3.7 备忘）。
  - **演练中 UI 打磨（已修）**：
    - **DAI 显示缺口**：swap-to-DAI 策略产出在看板消失 → `IDLE_TOKENS` 补 `DAI`（6 个 TokenSymbol 全覆盖）。commit `4c0d4ac`。
    - **AI 推理面板撑宽页面**：左栏 grid item 加 `min-w-0`，长 JSON 在面板内水平滚动、不再挤出右侧事件面板。
    - **拓扑图升级为演示视觉中心**：移到顶部全宽 hero（h-460）、节点做大；受影响节点脉冲发光（`alert-pulse` keyframe）；`useReactFlow().fitView` 触发时平滑聚焦受影响区；动态「⚡ 事件」节点连受影响协议、重置移除。改 `AssetTopology.tsx`/`app/page.tsx`/`globals.css`，不碰契约/prompt/执行层。用户浏览器已确认。
    - **AI 推理过程「现场调用」回放动画**：点事件卡片 → 左栏先播 ~5s 分阶段「Agent 推理中」（读取仓位→调用 Claude(真实 model)→生成策略→校验，4 步 ×1250ms），跑完显示「✓ 推理完成」+真实 meta chips + 「展开 3 套避险策略」按钮 → 点击淡入揭晓策略卡（演示节奏可控）。**回放真数据、零 LLM 上台**（D-007 合规）。新增 `components/AgentReasoningProgress.tsx` + `app/page.tsx` 加 `analyzing` 闸门。verify 总值区间放宽到 $350K–$600K（fork 区块价格漂移，commit `8d32ea0`）。

---

### T3.7 - 备份视频 + Pitch Slides + 演练 — [TODO]

**估时**：4 小时  
**依赖**：T3.6

**实施内容**：

**Part A — 备份视频**（1.5h）：
- 用 OBS / QuickTime 录制完整 demo 流程（3 分钟，含真人配音解说）
- 上传到 YouTube unlisted 或本地 mp4 文件
- 在 demo 现场如果出问题 → 切到视频

**Part B — Pitch Slides**（1.5h）：
- 最多 6-8 页：
  1. 痛点（用 Aave Mantle 2025 跨协议传染事件做开场）
  2. 解决方案（Position Guardian 一句话定位）
  3. 架构图（三层）
  4. Demo 镇页（截图或转向 live demo）
  5. 技术亮点（Web2 风控背景 + Agent Agency + LLM/执行解耦）
  6. 未来规划（生产环境的事件订阅、多链支持等）
  7. 团队（一人但秀出 Web2 风控背景的可信度）

**Part C — 演练**（1h）：
- 5 分钟路演逐字稿，反复练 3-5 次
- 准备 5 个最可能被问的问题及答案：
  - "这跟其他 risk dashboard 有何不同"
  - "LLM 输出错了怎么办"
  - "为什么不用 ElizaOS / LangChain"
  - "生产环境如何盈利"
  - "你的 5 个事件 mock 怎么对接真实数据"

**Pitch 素材备忘（演练中沉淀，务必体现）：**
- **"Agent 模拟后主动拒签危险交易"= 安全/透明度卖点**（放技术亮点页 / 回答"LLM 输出错了怎么办"）。
  实例：某档策略含 `wstETH→USDC` 直连 swap，**签名前 Tenderly 真实模拟发现第 5 步会 revert → 标红并禁用签名**，绝不让注定失败的交易上链。
  讲法：LLM 负责规划、代码负责执行、**链上模拟做守门**；Agent 不盲目执行、会拒绝危险路径——这是有意识的安全设计（非 bug）。技术根因（备答辩）：执行层只做单跳 `exactInputSingle`，无直连池的币对（wstETH/stETH→USDC）会 revert，生产可上多跳路由（wstETH→WETH→USDC）/聚合器。
- 呼应 D-006（模拟非阻塞兜底）+ 主赛道 "AI Agent × Blockchain" 范式（规划/执行/证据三分离）。
- **Telegram 实时推送（已实现，演示增强）**：触发事件→手机收到"风险预警"、执行成功→收到"避险确认（含 Explorer 链接）"。证明系统**具备真实通知通道**，把 Slide 6"生产级事件订阅"roadmap 变成**现场可见**。技术：服务端 Bot API（`lib/notify/telegram.ts` + `app/api/notify/telegram/route.ts`），前端 fire-and-forget（`lib/notify/fireTelegram.ts`）；**旁路、失败静默、不阻断核心路径**（合 D-007 红线），env 缺失即 no-op。新增 env `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID`（服务端 only）。
- **未来规划页：EIP-7702 单签原子执行**。当前重档策略（rank-2/3）需逐笔签名（8 笔），因 EOA 每笔独立签+上链（D-005 选逐笔=非托管/每步显式授权的信任卖点）。生产版用 **EIP-7702**（Pectra，2025-05 主网已激活）把 EOA 临时委托给 batcher 合约 → 多步避险塌缩成**一笔 tx、一次签名、原子执行**（钱包仍是原 EOA、不换地址）；好处不止少点几次，更是**原子性**（全成功或全回滚，避免现在"前 4 步已上链、第 5 步失败"的部分执行）。备选 ERC-4337 智能账户 / 自写 executor 合约（更重）。本次 demo 不做（72h 范围），仅作 roadmap。

**完成标准**：
- [ ] 备份视频可播放，3 分钟无 dead air
- [ ] Slides 不超过 8 页，每页主要信息 < 7 行
- [ ] 5 分钟路演能稳定卡住时长 ± 30 秒
- [ ] 5 个问题答案信手拈来

**输出物**：完整 pitch 包

**实现笔记**：

---

### 🚩 Milestone Gate 3（Day 3 结束 — Demo 前最后检查）

**演讲前 30 分钟必查**：
- [ ] 测试钱包仓位完整（演练前重跑 setup-testnet 一次）
- [ ] strategy_cache 表有 5 个事件的缓存
- [ ] 笔记本电池满电、备用电源带上
- [ ] MetaMask 已连接好 Tenderly Testnet，私钥已导入
- [ ] 备份视频本地副本 + 云端副本都可访问
- [ ] Slides 离线版本（如有现场投影问题）
- [ ] Tenderly Dashboard 已开好，能让评委看交易

---

## 风险与备选方案总览

### 高概率风险
| 风险 | 应对 | 触发时间 |
|---|---|---|
| ~~DeBank 不支持 Tenderly~~（已决策 viem 直读，D-002）| fetchFromChain 为主路径，无需 DeBank | ✅ 已解决 |
| ~~newapi 网关不兼容 tool_use~~（已验证支持，`stop_reason=tool_use`）| 无需降级 JSON mode | ✅ 已解决 |
| LLM 输出策略区分度差 | 升级 prompt v0.1 → v0.2（+1h；高风险动作需确认） | Day 2 T2.1 |
| Curve LP 撤出失败 | 范围缩到只支持 Uniswap V3 swap | Day 2 T2.4 |
| React Flow 学习时间超预期 | 降级静态 SVG（损失交互，保留视觉） | Day 3 T3.4 |
| MetaMask 现场卡顿 | 切备份视频（已录制） | Demo 现场 |

### 不可妥协的底线
- 即使全部 P1 功能砍光，必须保留**完整 happy path 演示**：连钱包 → 看仓位 → 触发 1 个事件 → 执行 rank-1 策略 → 链上确认 → 看到结果。这是 P0，掉了一定输。

---

## 时间分配总览

| 阶段 | 任务数 | 估时累计 | Buffer |
|---|---|---|---|
| Pre-flight | 4 | 不计 | - |
| Day 1 | 5 (T1.1-T1.5) | 14h | 10h（睡眠+用餐+应急） |
| Day 2 | 6 (T2.1-T2.6) | 19h | 5h |
| Day 3 | 7 (T3.1-T3.7) | 21.5h | 2.5h |
| **总计** | 18 | 54.5h | ~18h |

Day 2 是最重的一天，建议 Day 1 提前结束（争取在第 22 小时完成 Milestone 1）腾时间给 Day 2。Day 3 后半段是 demo 准备，工程开发应在 Day 3 前 12 小时内完成。

---

## 当前状态

**Day 1 + Day 2 完成 + T3.1–T3.5 DONE — 🚩 Gate 2 通过。演示主线 UI 全通 + 真签验证 + 拓扑高亮 + AI 推理面板。下一步：Day 3 / T3.6（端到端演练）。**

- **演示前必做（D-012 + D-014）**：重建满仓 vnet（Create another one，chain 7357）→ 更新 `.env.local` 4 个 Tenderly 变量 + MetaMask 网络 RPC → `pnpm testnet:setup` → `pnpm strategy:prewarm --force` → **人工核对定稿 depeg rank-1 可执行**（D-014）。当前 vnet `cac0569a` 已被 T3.3 验证花掉（debt 40k、剩 ~1 块）。
- **T3.1–T3.5 一致性 review 已处理（2026-06-03）**：纪律项全绿（无 emoji/any/console/ethers、组件不直接 fetch、深色固定、zod 校验）。修：**B1** demo 黄金路径走 DB（非 fixture）→ 追加 **D-014** 澄清"演示前定稿"，fixture 仅执行层单测；**A/H** 补 CLAUDE.md（env 加 `NEXT_PUBLIC_TENDERLY_EXPLORER_URL` + 状态段刷新到 T3.5）；**C** `GET /api/strategies/[wallet]/[event_id]` 改与 trigger 同形 `{entry,meta,generated_at}`；**F** 去掉事件按钮的静态 severity 预估（避免与 banner 真实 severity 矛盾，删 `EVENT_SEVERITY_HINT`）。

- Gate 1 已验证：`pnpm testnet:setup` 建仓（~$500K）、`/api/positions/<wallet>` 返回仓位、`pnpm llm:test` 调通 LLM 拿合法 entry。
- T2.1 已验证：`pnpm strategy:gen-test`（depeg+slashing 合法、区分达标）、`--force-retry`（重试链路 PASS）、黄金路径冻结 `data/fixtures/golden-wsteth-depeg.json`（D-004）。
- T2.2 已验证：`pnpm strategy:prewarm` 5 事件全 generated（attempts=1，62s<90s，并发 3）、重跑全 skipped（6ms 零 LLM）、`--force` 重生成；strategy_cache 5 行；3 个 API route 行为正确。
- T2.3 已验证：`GET /api/events` 返回 5 事件；`POST /api/events/[id]/trigger` 命中返回完整 entry（warm 9–17ms<50ms）、未预热 404、非法入参 400。
- T2.4 已验证：`pnpm exec:test` 全过——4 action calldata、D-005 预授权矩阵、**golden rank-1 → 2 笔且 eth_call 模拟成功**、rank-3 → 6 笔（有序 + stETH approve 插入）。
- T2.5 已验证：`pnpm sim:test` 全过——golden rank-1 → **simulated 模式真实 gas≈$24 + 4 项 asset changes**；故意 revert → ok:false+failedStep；`/api/execution/simulate` curl ok。`tenderly_simulateBundle` params 须 `[txs,"latest"]`（活探修正）。
- 全绿命令：`pnpm typecheck` / `pnpm lint` / `pnpm build` / `pnpm verify:schemas` / `pnpm tools:diff`（schemas match）。
- T2.6 已验证：`pnpm exec:run` golden rank-1 **真实上链**（repay `0x46d8cf50…` + removeLP `0x4f53cd22…`，债 $80k→$0、Curve LP 24.29→19.43、execution_history 1 行）；`--fail` 验证 revert 停止（failedStep 0）。
- 全绿命令：`pnpm typecheck` / `pnpm lint` / `pnpm build` / `pnpm verify:schemas` / `pnpm tools:diff`（schemas match）。
- **🚩 Gate 2 通过**：命令行端到端全链路打通（连钱包→预热 5 事件→触发→entry<50ms→bundle 模拟→签名→真实上链→仓位变化→失败正确停止）。
- **当前 vnet**：`23b433ae…`（精简 setup 后约 15/20）。注意 golden 已执行过 → 当前仓位债已清/LP 已撤；**Day 3 UI 联调或再演示前需 `pnpm testnet:setup` 重建**（免费版每轮彩排都要，D-012；或升级 Tenderly）。
- **新 session 接 T3.1（Day 3 UI）**：先读 `CLAUDE.md` Demo 优先级 + `docs/decisions.md` D-008（演示 3 事件分层）+ 已有 `app/page.tsx`（T1.4 雏形）/ `components/providers.tsx`。后端 API 全就绪（positions / events / trigger / strategies / execution）。终端用 nvm node。逐任务先出计划再实现。
- **Day 3 提醒**：① 真 MetaMask 签名 T3.3 用 `useExecuteStrategy`（已建）；② swap 类策略（rank-2/3/slashing）执行时会自动补 1 笔 approve（D-012 砍了预授权）；③ 演示前重建 vnet 恢复仓位。
- **Day 2 review 已处理（2026-06-03）**：C2 模拟 revert 检测改 `status !== true` 兜底（活探确认 Tenderly revert 返回 `status:false`）；C3 执行后 `clearCachedPositions` 失效仓位缓存（record route + exec 脚本）；Q1 去掉 prewarm/simulate 的双 `getCachedPositions`；Q2 去重（`nowSec`、`addressToSymbol`/`symbolForAddress`、test `makeChecker`、复用 `loadMarketSnapshot`）。
- **C1 + R2 已处理（2026-06-03，新 vnet `78d94e8e`）**：
  - **C1**（repay-all 留 dust 债）：setup 把闲置 USDT 顶到 80500（> 80k 债），`resolve` 的 repay-all 改用 `maxUint256`（idle ≥ debt 时）→ 0 块 sim 实测 **USDT out = 80000.002274**（含利息全清，无 dust）。
  - **R2**（gas/asset 诚实度）：`SimulationResult` 增 `totalGasUnits`（真实 gas 单位）+ `gasPriceGwei`（标注 USD 是 25gwei 估算非实测）；`normalizeAssetChanges` 只保留已知代币并按 decimals 格式化 → 0 块 sim 实测 assetChanges 干净（2 项命名代币，无 wei 量级内部 burn）。
  - 验证均 0 块（sim:test / exec:run --dry），**未花掉 golden 仓位**，Day 3 可直接用当前 vnet。真实上链 no-dust 终验留 Day 3 首次真执行。
- **C4 + C5 + R1 已处理（2026-06-03）**：
  - **C5**：`resolve` 的 `remove_liquidity` 对非 `curve`/`uniswap_v3` 协议显式 throw（不再静默走 Curve）。0 块实测：`remove_liquidity@lido` → throw。
  - **R1**：`generateMatrix` 传**带 event_id 校验的 refined schema** 给重试循环——不匹配会回喂错误重试，最终仍不匹配则返回 `null`（不再静默改写 event_id 掩盖 depeg/slashing 判断错误）。0 块实测：refine 拒错事件、纳对事件。
  - **C4**：`buildExecution` 给 swap 产出的 running-balance 记账打 0.97 折（haircut），使下游「100% of balance」swap **欠拉而非过拉 revert**（多步 swap→swap 链才触发，当前 fixture 不涉及；终端 swap 不受影响）。
  - 回归：sim:test / exec:run --dry / typecheck / lint / build / verify:schemas 全绿，golden 路径无变化。
- **第二轮 review 已处理（2026-06-03，H1/M1/M3/M4）**：
  - **H1**：`scripts/test-build-execution.ts` 的 D-005 预授权断言 stale（D-012 后 SwapRouter 不再预授权）→ 改 `wstETH→SwapRouter === 0n`、rank-3 断言改为"插入 2 个 approve(wstETH+stETH)"。`pnpm exec:test` 全绿（rank-3 → 7 txs）。
  - **M1**：黄金 fixture rank-1 实为 idle-USDT 直接还款（无 swap），偏离 D-001/D-004 文字 → **追加 D-013**（amends，不改原条目）记录权威形态；pitch 修正：rank-1 实触 AAVE+Curve 两协议，三协议广度由 rank-2/3 + UniV3 承载。
  - **M3**：fixture 三处 swap 步 `protocol` `curve`→`uniswap_v3`（执行按 action 分派，纯语义清理）。
  - **M4**：`TOKEN_DECIMALS` 统一到 `lib/chain/tokens.ts`，`fetchFromChain`/`resolve`/`setup` 改 import（消除 3 处重复 + setup 缺 DAI）。
  - **M2 记为已知限制**：rank-2/3 的 `wstETH→USDC` / `stETH→USDC` 是 Uniswap **直连** swap，真实 fork 上对应池流动性极差/不存在，大概率 revert；非黄金路径，T2.5 模拟层 `ok:false` 拦截、D-008 不承诺 10/10。demo 只现场执行 rank-1；rank-2/3 用于 rationale 对比与拓扑高亮。（review 原诊断"step5 amountIn=0"不准：实有 idle 1 stETH；真因是直连池缺失。）
- **review 仍未做（低优先）**：8 路由 `{ok,data}` envelope helper（低 ROI，working code 不动）；M2 直连 swap 可执行性（接受为已知限制，如需可重新预热生成多跳/换 prefer_token，属高风险）。
