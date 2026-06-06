# Position Guardian

**DeFi 用户的个性化风险预警 + 一键链上避险 AI Agent。**

Hackathon 项目，72 小时单人开发，目标：AI Agent × Blockchain 主赛道前三 + 顺带拿 Special Awards。

---

## 项目定位

### 是什么
- 用户连接钱包后，AI Agent 异步为其每个仓位、针对每个预定义风险事件，**预生成**避险策略矩阵
- 风险事件触发时，5 秒内向用户呈现：个性化简报 + 3 套从稳健到激进的策略 + 一键链上执行
- 体现"AI Agent × Blockchain"的核心范式：**LLM 做规划、代码做执行、链上动作做证据**

### 不是什么
- ❌ 不是实时风险扫描仪表盘（评委会说：这只是接了 GPT 的看板）
- ❌ 不是跨协议风险传染建模系统（学术化、3 天做不完）
- ❌ 不是闪电贷套利或 MEV 机器人（复杂度太高）
- ❌ 不是多用户/通用产品（演示焦点是"个性化"，单测试钱包即可）

### 目标奥项
- **主冲**：主赛道前三（完成度 + 工程深度 + 演示稳定性是最高优先级）
- **顺带**：Security/Risk Agent、AI for Transparency、Public Good 三个 Special Award

---

## 核心架构（三层）

```
┌─────────────────────────────────────────────────────┐
│  离线层（LLM 规划）                                  │
│  - 用户连钱包 → 调 Claude API 为每个事件生成策略矩阵 │
│  - 结果缓存到 SQLite                                 │
│  - 详见 docs/offline-layer.md                       │
└─────────────────────────────────────────────────────┘
                       ↓
┌─────────────────────────────────────────────────────┐
│  信号层（事件触发）                                  │
│  - 手动按钮触发预定义事件（demo 简化）              │
│  - 事件 → 匹配缓存策略 → 推送前端                   │
│  - 详见 docs/signal-layer.md                        │
└─────────────────────────────────────────────────────┘
                       ↓
┌─────────────────────────────────────────────────────┐
│  执行层（链上 Agency 证明）                          │
│  - 策略 → 构造 calldata → Tenderly 模拟 → 用户签名 │
│  - 真实交易上链（在 Tenderly Virtual Testnet）       │
│  - 详见 docs/execution-layer.md                     │
└─────────────────────────────────────────────────────┘
```

**Agency 在哪里体现**：执行层的"真实交易上链"是评委判定"这是 Agent 不是 Dashboard"的关键证据。这一步必须能演示。

---

## 关键技术决策

| 决策 | 选择 | 为什么 |
|---|---|---|
| 包管理器 | **pnpm** | 速度快、磁盘占用低 |
| 前端框架 | **Next.js 16 (App Router) + TypeScript** | 前后端一体，省协调 |
| UI 库 | **Tailwind + shadcn/ui** | 默认质感不丑，组件齐全 |
| 拓扑可视化 | **React Flow (@xyflow/react)** | 学习曲线低于 D3，hackathon 友好 |
| 数据校验 | **zod** | 所有跨边界数据强制校验（LLM 输出、API 响应、env） |
| Web3 库 | **viem**（不要混用 ethers） | 类型安全、API 现代 |
| 钱包连接 | **wagmi + RainbowKit** | 标准选择 |
| 数据库 | **better-sqlite3** | 零配置、同步 API、单人项目够用 |
| Agent 框架 | **手写 loop + Claude tool_use** | 拒绝 LangChain / ElizaOS，可控性优先 |
| LLM API | **Claude API（兼容 baseURL 覆盖）** | 支持 newapi 网关 |
| 本地链环境 | **Tenderly Virtual Testnet (fork mainnet)** | 状态持久化 + State Override，比 Anvil 在 demo 时稳定 |
| 用户仓位数据 | **viem 直读 Tenderly RPC** | DeBank 看不到私有 fork 状态；直读链 100% 稳定（见 D-002）|
| 协议状态数据 | **DefiLlama API（仅离线/可选）** | demo 走预录快照 `data/market-snapshot.json`（D-007），不在演示路径实时拉 |

**反悔成本提示**：表中所有决策若要变更，须先在 `docs/decisions.md` 记录变更原因。

---

## 范围与目标链

### 目标链
**Ethereum 主网 only**（Tenderly fork mainnet，自定义 **chain id 7357**，见 D-011）。

- 不做 L2（Base/Arbitrum/Optimism），不做跨链
- 理由：主网协议密度最高（AAVE / Lido / Curve / Uniswap），评委对主网协议秒懂，省叙事成本
- Tenderly Virtual Testnet 必须 fork mainnet；chain id 用自定义 **7357**（不用 1，避免 MetaMask 与真实主网路由冲突，见 D-011）

### 故意不在范围内
以下功能可能"看起来更好"，但**不要主动添加**（除非用户明确要求）：
- 多链支持
- 跨链桥风险事件（虽然这是项目最初的洞察，但单一钱包 + 主网叙事下省略它收益更高）
- 实时数据流（所有"事件"通过按钮手动触发；市场状态用预录快照）
- 用户认证/账户系统（钱包地址即身份）
- 生产级错误处理（关键路径有 fallback 即可，不做异常分级）
- 自动化执行（必须用户签名，绝不代签）

---

## RiskEvent 库（5 个事件）

完整定义见 `docs/risk-events.md`。这里列简表，让 Claude Code 知道范围。

| ID | 事件 | 影响资产 | 历史参照 |
|---|---|---|---|
| `evt_wsteth_depeg` | wstETH/ETH 脱锚 > 3% | wstETH | 2022 stETH 折价 7% |
| `evt_usdc_depeg` | USDC 脱锚 > 1% | USDC | 2023-03 SVB 事件 |
| `evt_aave_utilization_spike` | AAVE V3 单一资产 Utilization > 95% | 被挤兑资产 | 2023 CRV 大户挤兑 |
| `evt_lido_slashing` | Lido 验证者大规模 slashing | wstETH / stETH | 历史"担忧"事件 |
| `evt_oracle_deviation` | Chainlink 预言机偏离 > 2% | 被操纵资产 | Mango Markets、bZx |

### 事件设计要点
- `evt_wsteth_depeg` 和 `evt_lido_slashing` 都影响 wstETH，但策略路径必须不同：
  - 脱锚：偏"等待市场修复 / 限价卖出"
  - Slashing：底层价值永久折损，"无论价格强制减仓"
  - 这种区分是 AI Agent 的"判断深度"体现，pitch 时要强调
- 每个事件在 demo 中通过 UI 按钮手动触发，模拟生产环境的事件订阅推送

---

## 演示钱包构造

### 目标
准备一个**有真实 DeFi 仓位结构**的测试钱包，让评委演示时看到 ~$500K 的总价值。

### 方法（用 Tenderly State Override）
1. 在 Tenderly 创建 Virtual Testnet，fork mainnet 最新区块
2. 用 `tenderly_setBalance` 给测试钱包打入 ETH 用于 gas
3. 用 `tenderly_setErc20Balance` 直接 mint：
   - 50 wstETH
   - 50,000 USDC
   - 30 ETH（用于 LP）
4. 通过 `tenderly_setStorageAt` 或直接交易交互，构造仓位：
   - AAVE V3：supply 50 wstETH + 50,000 USDC，borrow 80,000 USDT（注：实测 50k USDC 未被 AAVE 计为 collateral，属 reserve 配置，非 bug）
   - Curve：在 stETH/ETH 池注入 LP（约 $95K；真实池为 WETH/stETH plain pool `0x828b154…`，见 D-002 与 T1.3 笔记，"wstETH/ETH" 是早期叫法）
   - Uniswap V3：ETH/USDC 仓位（约 $162K）
5. **预授权所有 spender**（D-005）：给 Curve 池 / Uniswap router / AAVE Pool 打满 approve，使 demo 现场执行 rank-1 只需签 3 笔动作交易、无 approve 弹窗

具体脚本路径：`scripts/setup-testnet.ts`

### 私钥处理
- 测试钱包私钥放在 `.env.local`（NEVER commit）
- 仅用于 Tenderly Virtual Testnet，不要在主网用任何真实钱包

---

## 工作流约束（核心纪律 — 务必遵守）

### 任务推进方式
**全程在线监督模式**：
1. 每个任务开始前，Claude Code 必须先输出实现计划（要修改/创建哪些文件、关键逻辑思路），等待我确认后再动手
2. 任务推进中遇到"高风险动作"（见下方清单）必须暂停询问
3. 普通业务代码（CRUD、UI 组件、纯逻辑函数）可自主推进
4. 每完成一个 TASKS.md 中的任务，必须更新该任务状态、补充实现笔记、并 git commit

### "高风险动作"清单（必须先征求确认）
- 修改 zod schema / 数据契约（`lib/types/` 下任何文件）
- 修改 `docs/prompts/` 下的任何 prompt 模板
- 修改 `docs/decisions.md`（决策日志只增不改）
- 新增 npm/pnpm 依赖
- 删除任何已存在的文件
- 修改环境变量名或新增 env 变量
- 修改 `CLAUDE.md` 本身
- 改动 RiskEvent 库（新增/删除/修改事件定义）
- 任何"重构"性质的改动（跨多个文件的同步修改）
- 修改 Tenderly RPC 配置或 chain ID

### 普通动作（可自主推进）
- 新建 React 组件（UI 层）
- 实现既定签名的函数体
- 写测试用例
- 修复明确的类型错误或运行时 bug
- 添加注释或重命名局部变量
- 调整 Tailwind class、样式微调

---

## 反模式（不要做）

### 架构层
- ❌ 用 LLM 计算精确金额（LLM 给 `amount_pct`，代码算绝对值）
- ❌ 在事件触发的执行路径上同步调用 LLM（必须用预生成缓存）
- ❌ 引入 LangChain / AutoGen / CrewAI / ElizaOS（手写 loop 200 行内搞定）
- ❌ 自己起 Express/Fastify 后端（用 Next.js API Routes）
- ❌ 用 Redis/BullMQ 做任务队列（用 setInterval + in-memory）
- ❌ 写自己的链上 indexer（仓位用 viem 直读 Tenderly RPC、协议数据用 DefiLlama）

### 代码层
- ❌ 用 `any` 类型（TS strict 模式）
- ❌ LLM 输出不经 zod 校验直接消费
- ❌ 在 React 组件里直接 fetch（用 server actions 或 API route）
- ❌ 混用 viem 和 ethers
- ❌ 用 console.log 调试不删（用 `lib/logger.ts` 包装）

### Demo 层
- ❌ 用 emoji 装饰 UI（评委是技术人，要严肃质感）
- ❌ 演示路径上有任何"实时网络可达"硬依赖（demo 前所有数据预录）
- ❌ 把 LLM 实时调用放在 demo 关键路径上（API 网关可能延迟或失败）

---

## 代码风格

### TypeScript
- `strict: true`，禁用 `any`、`@ts-ignore`（必要时用 `@ts-expect-error` 加注释说明）
- 优先函数式，避免 class（除非框架要求）
- 关键数据结构必须有 zod schema，从 schema 推导出 TS 类型（`z.infer<typeof X>`）

### 文件组织
```
position-guardian/
├── CLAUDE.md                  # 本文件
├── TASKS.md                   # 任务清单
├── docs/                      # 设计文档
│   ├── decisions.md
│   ├── data-contracts.md
│   ├── offline-layer.md
│   ├── signal-layer.md
│   ├── execution-layer.md
│   ├── risk-events.md
│   ├── demo-script.md
│   └── prompts/
│       └── strategy-planner.md
├── app/                       # Next.js App Router
│   ├── api/                   # API Routes
│   ├── (routes)/              # 页面
│   └── layout.tsx
├── lib/
│   ├── types/                 # zod schema + 推导类型
│   ├── llm/                   # Claude API 客户端 + agent loop
│   ├── chain/                 # viem 客户端 + 交易构造
│   ├── positions/             # 链上仓位查询（viem 直读）
│   ├── strategy/              # 策略生成与执行
│   ├── events/                # RiskEvent 触发与匹配
│   ├── db/                    # SQLite 封装
│   └── logger.ts
├── components/                # React 组件
│   └── ui/                    # shadcn 组件
├── scripts/                   # 工具脚本（如 setup-testnet.ts）
└── public/
```

### 命名约定
- 组件文件：`PascalCase.tsx`
- 工具函数：`camelCase.ts`
- 类型定义：`X.types.ts` 或 schema 内 `XSchema`
- API 路由：`route.ts`（Next.js 约定）

### 错误处理
- 所有 LLM 调用必须有 fallback（API 挂时返回缓存或默认值，不抛错到 UI）
- 所有 viem 交易构造必须先 `simulateContract`，失败提前返回
- API Route 用 `try/catch` 包装，统一返回 `{ ok: boolean, data?: T, error?: string }`

---

## viem 参考模式（重要 — 因为不熟悉）

### 客户端初始化（`lib/chain/clients.ts`）
```typescript
import { createPublicClient, defineChain, http } from 'viem';

// chain id 必须是 7357（D-011）——不要用 viem 的 mainnet(id=1)，否则 wagmi/viem 的 chainId 校验会报错。
// 真实实现见 lib/chain/chains.ts(tenderlyChain) 与 lib/chain/clients.ts。
const tenderlyChain = defineChain({
  id: 7357,
  name: 'Tenderly Mainnet Fork',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: { default: { http: [process.env.TENDERLY_RPC_URL ?? ''] } },
});
export const publicClient = createPublicClient({
  chain: tenderlyChain,
  transport: http(process.env.TENDERLY_RPC_URL),
});

// walletClient 在前端用 wagmi 提供的 hook 获取，不在这里初始化
```

### 读取 ERC20 余额
```typescript
import { erc20Abi } from 'viem';

const balance = await publicClient.readContract({
  address: '0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0', // wstETH on mainnet
  abi: erc20Abi,
  functionName: 'balanceOf',
  args: [userAddress],
});
```

### 模拟交易（执行前必做）
```typescript
const { request } = await publicClient.simulateContract({
  address: contractAddress,
  abi: contractAbi,
  functionName: 'someAction',
  args: [...],
  account: userAddress,
});
// request 可直接传给 walletClient.writeContract 执行
```

### 用户签名并发送交易（前端 wagmi 方式）
```typescript
import { useWriteContract } from 'wagmi';

const { writeContract } = useWriteContract();
writeContract({
  address: contractAddress,
  abi: contractAbi,
  functionName: 'someAction',
  args: [...],
});
```

### Tenderly State Override（仅在 setup 脚本中）
直接走 `eth_sendRawTransaction` 不行，要用 Tenderly 的 admin RPC 方法：
```typescript
import { http, createPublicClient } from 'viem';

const tenderlyAdmin = createPublicClient({
  transport: http(process.env.TENDERLY_ADMIN_RPC_URL),
});

// 用 tenderly_setErc20Balance 给地址 mint 代币
await tenderlyAdmin.request({
  method: 'tenderly_setErc20Balance',
  params: [
    wstethAddress,
    [userAddress],
    '0x2b5e3af16b1880000', // 50 wstETH in hex (with 18 decimals)
  ],
});
```

详细 Tenderly API 参考见 `docs/api-references/tenderly.md`。

---

## 环境变量

`.env.local` 模板（NEVER commit；提供 `.env.example` 占位）：

```bash
# === LLM (newapi 网关或 Anthropic 官方) ===
ANTHROPIC_API_KEY=sk-xxx
ANTHROPIC_BASE_URL=https://your-newapi-gateway.com      # host only，勿带 /v1（SDK 自动拼 /v1/messages，带 /v1 会 404）；留空走官方
ANTHROPIC_MODEL=claude-opus-4-8                          # 网关支持的模型（本项目用 opus-4-8）；注意该模型不传 temperature

# === Tenderly Virtual TestNet (fork mainnet, chain id 7357) ===
TENDERLY_RPC_URL=https://virtual.mainnet.xx.rpc.tenderly.co/xxx          # Public RPC（前端/viem）
TENDERLY_ADMIN_RPC_URL=https://virtual.mainnet.xx.rpc.tenderly.co/xxx    # Admin RPC（State Override / simulateBundle）
TENDERLY_EXPLORER_URL=https://dashboard.tenderly.co/explorer/vnet/xxx    # 演示给评委看交易
NEXT_PUBLIC_TENDERLY_RPC_URL=...                                        # = Public RPC，暴露给浏览器（wagmi/RainbowKit）
NEXT_PUBLIC_TENDERLY_EXPLORER_URL=...                                   # = Explorer URL，暴露给浏览器（UI 链接已执行交易，T3.3）
# 以下三项可选，仅 REST API fallback 用（核心流程走 Admin RPC，不需要）
TENDERLY_ACCOUNT_SLUG=xxx
TENDERLY_PROJECT_SLUG=xxx
TENDERLY_ACCESS_KEY=xxx

# === 外部数据 API ===
# DeBank 已弃用（D-002，改 viem 直读 Tenderly RPC）
# DefiLlama 不需要 key；市场数据用预录快照 data/market-snapshot.json

# === 测试钱包（仅 Tenderly Virtual Testnet 用）===
TEST_WALLET_ADDRESS=0xxx
TEST_WALLET_PRIVATE_KEY=0xxx   # NEVER 在主网使用

# === App ===
NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=xxx   # RainbowKit 需要
DATABASE_PATH=./data/position-guardian.db
```

### Claude API 客户端配置（适配 newapi）
```typescript
// lib/llm/client.ts
import Anthropic from '@anthropic-ai/sdk';

export const claude = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY!,
  baseURL: process.env.ANTHROPIC_BASE_URL || undefined,  // 留空走官方
});
```

---

## 关键命令

```bash
# 开发
pnpm dev                    # 启动 Next.js dev server
pnpm build                  # 生产构建（每次大改动后验证一次）
pnpm lint                   # ESLint
pnpm typecheck              # tsc --noEmit

# 数据库
pnpm db:init                # 初始化 SQLite schema
pnpm db:reset               # 清空并重建

# Tenderly 测试网
pnpm testnet:setup          # 执行 scripts/setup-testnet.ts
pnpm testnet:verify         # 验证测试钱包仓位是否如期

# LLM 预热
pnpm strategy:prewarm       # 为测试钱包预生成所有事件的策略矩阵（T2.2 起可用）
```

---

## Demo 优先级 / 取舍标准

主冲主赛道前三的策略下，时间紧张时按以下顺序砍功能：

### 必须有（P0 — 缺一不可）
1. 钱包连接 → 看到仓位列表
2. 触发任一事件 → 看到针对该钱包的个性化简报
3. 看到 3 套策略 → 选择并签名 → 真实交易上链（在 Tenderly Testnet）
4. 5 分钟稳定演示，10 次重复均成功

### 应该有（P1 — 主赛道前三需要）
1. React Flow 拓扑图（哪怕静态版本）
2. 5 个事件中至少 3 个有完整策略矩阵和不同的视觉表现
3. "AI 推理过程" 折叠面板（展示 Claude tool_use 原始 input/output）
4. 简报文案的可读性打磨（人工微调一遍 LLM 输出）

### 可以砍（P2 — 时间不够先砍这些）
1. 拓扑图的动画/glow 效果
2. 5 个事件全部完整，可以演示 3 个
3. 仓位变化时自动重新预热策略
4. 市场数据实时刷新
5. 生产级错误处理细节

---

## 工程纪律

### Git Commit
- 每完成一个 TASKS.md 任务立即 commit
- **Commit message 规范见 `AGENTS.md`（唯一权威源）**：
  格式 `type: [Txx ]Summary`，type ∈ feat/fix/docs/refactor/chore/test/perf/deps，
  首词大写、英文、祈使句、gpg 签名、无 AI 署名。
- refactor / deps 改动各自单独 commit（deps 的 body 写引入理由）。

### Decision Log
- 任何非平凡的设计选择，追加到 `docs/decisions.md`
- 格式见该文件首部模板（context / 选择 / 理由 / 替代方案）
- 决策一旦记录不要修改，要变更则追加新条目并标注"supersedes D-XXX"

### Prompt 更新
- 任何 LLM prompt 改动必须更新 `docs/prompts/` 下对应文件
- 在 git commit message 中明确写 "prompt update"
- 改完后必须用测试钱包验证一次，并把样例输出贴回 prompt 文档

### TASKS.md 维护
- 每个任务有四种状态：`[TODO]` / `[DOING]` / `[DONE]` / `[BLOCKED]`
- 完成后追加"实现笔记"：关键文件、踩的坑、可能的后续优化
- BLOCKED 状态必须写明阻塞原因

---

## 当前项目状态

**Day 1 + Day 2 完成（Gate 1/2 通过）+ Day 3 T3.1–T3.6 完成。下一步：T3.7（备份视频 + Pitch Slides + 路演）。**

- **权威文档**：决策 `docs/decisions.md`（D-001…D-014）；整体设计 `docs/superpowers/specs/2026-06-02-position-guardian-design.md`；数据契约 `docs/data-contracts.md`；LLM prompt 与调用规格 `docs/prompts/strategy-planner.md`；事件库 `docs/risk-events.md`；**任务进度与实现笔记以 `TASKS.md` 为准**。冲突处以 decisions.md 为准。
- 已完成：Day 0 准备 + **T1.1–T1.5**（脚手架 / 数据契约 / 测试钱包仓位 / 仓位读取 / LLM 客户端）+ **T2.1–T2.6**（离线策略生成+预热缓存 / 信号层事件触发 / 执行层 calldata+Tenderly 模拟+签名上链，golden rank-1 已真实上链验证）+ **T3.1–T3.5**（仓位看板 / 事件触发面板+三策略 / 一键执行（已浏览器真签验证）/ React Flow 资产拓扑高亮 / AI 推理面板）+ **T3.6**（端到端 10 次演练 + bug 修复：拓扑中心化、AI 推理回放动画、DAI 显示、prewarm 绕陈旧缓存等；主线稳定）。
- **黄金路径来源（重要，见 D-013/D-014）**：demo 触发读 `strategy_cache`（DB，`prewarm --force` 刷新），**非**冻结 fixture；`data/fixtures/golden-wsteth-depeg.json` 仅执行层单测用。演示前需重建满仓 vnet + `prewarm --force` + 人工核对定稿当场 depeg rank-1。
- **新 session 接 T3.6 的前置**：① 终端用 nvm node（见 AGENTS.md）；② `.env.local` 已配齐（网关 host 无 /v1；Tenderly 4 个 URL + `NEXT_PUBLIC_TENDERLY_EXPLORER_URL`）；③ **`next dev`（Turbopack）在受限环境 spawn 失败 → 用 `pnpm build && pnpm start` 预览**（见 TASKS T3.1 笔记）；④ 免费 vnet 每个 **~50 块**、setup 吃 ~13 笔，**一个 vnet 够 setup + 整轮演练、无需每轮重建**；真正的瓶颈是**账户级 RU 配额**（跨 vnet 共享，详见 `KNOWN_ISSUES.md`）；仓位被执行改乱时才重建（D-012）；⑤ 按 `TASKS.md` Day 3 逐任务执行。
