/**
 * Build the demo wallet's DeFi positions on the Tenderly Virtual TestNet.
 * Run: `pnpm testnet:setup` (add `--force` to rebuild over existing positions).
 *
 * Positions (≈$500K):
 *   AAVE V3   : supply 50 wstETH + 50,000 USDC, borrow 80,000 USDT
 *   Curve     : WETH/stETH plain pool LP (≈$95K)
 *   Uniswap V3: USDC/WETH 0.05% NFT position (≈$160K)  [real mint, idle fallback]
 *   idle      : leftover USDC / WETH / ETH / borrowed USDT
 * Also pre-approves execution-time spenders (D-005).
 */
import { parseUnits, parseEther, maxUint256, erc20Abi, zeroAddress, toHex, type Address } from 'viem';
import { publicClient, getWalletClient } from '@/lib/chain/clients';
import { setBalance, setErc20Balance } from '@/lib/chain/tenderly';
import { TOKEN_ADDRESSES } from '@/lib/types/tokens';
import {
  CONTRACTS,
  AAVE_POOL_ABI,
  CURVE_POOL_ABI,
  LIDO_STETH_ABI,
  UNIV3_POOL_ABI,
  UNIV3_NPM_ABI,
} from '@/lib/chain/abis';
import { TOKEN_DECIMALS as DEC } from '@/lib/chain/tokens';
import { logger } from '@/lib/logger';

const wallet = getWalletClient();
const me: Address = wallet.account.address;
const force = process.argv.includes('--force');

async function waitOk(label: string, hash: `0x${string}`): Promise<void> {
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  if (receipt.status !== 'success') throw new Error(`${label} reverted (${hash})`);
  logger.info('setup', `${label} ✓ ${hash}`);
}

async function approve(token: Address, spender: Address, label: string): Promise<void> {
  const hash = await wallet.writeContract({
    address: token,
    abi: erc20Abi,
    functionName: 'approve',
    args: [spender, maxUint256],
  });
  await waitOk(`approve ${label}`, hash);
}

async function main(): Promise<void> {
  logger.info('setup', `wallet ${me}`);

  // Idempotency guard: if AAVE already has debt, assume built.
  // NOTE: --force does NOT tear down existing positions — it re-supplies/borrows
  // ON TOP of them, doubling balances. Only run --force on a FRESH vnet (the
  // intended workflow per D-012: rebuild the vnet each demo), never to "rebuild"
  // a vnet that already has positions.
  const acct = await publicClient.readContract({
    address: CONTRACTS.AAVE_V3_POOL,
    abi: AAVE_POOL_ABI,
    functionName: 'getUserAccountData',
    args: [me],
  });
  if (acct[1] > 0n && !force) {
    logger.warn('setup', 'AAVE debt already present — wallet looks set up. Create a FRESH vnet rather than --force (which would stack positions).');
    return;
  }

  // 1) Mint base assets (ETH via setBalance; standard ERC20 via setErc20Balance).
  await setBalance(me, toHex(parseEther('20'))); // gas + Lido submit
  await setErc20Balance(TOKEN_ADDRESSES.wstETH, me, toHex(parseUnits('51', DEC.wstETH)));
  await setErc20Balance(TOKEN_ADDRESSES.USDC, me, toHex(parseUnits('140000', DEC.USDC)));
  await setErc20Balance(TOKEN_ADDRESSES.WETH, me, toHex(parseUnits('40', DEC.WETH)));
  logger.info('setup', 'minted ETH/wstETH/USDC/WETH');

  // stETH is share-based — mint by submitting ETH to Lido (≈1:1).
  await waitOk(
    'lido submit 15 ETH',
    await wallet.writeContract({
      address: CONTRACTS.LIDO_STETH,
      abi: LIDO_STETH_ABI,
      functionName: 'submit',
      args: [zeroAddress],
      value: parseEther('15'),
    })
  );

  // 2) AAVE: supply wstETH + USDC, borrow USDT (variable rate = 2).
  await approve(TOKEN_ADDRESSES.wstETH, CONTRACTS.AAVE_V3_POOL, 'wstETH->AAVE');
  await approve(TOKEN_ADDRESSES.USDC, CONTRACTS.AAVE_V3_POOL, 'USDC->AAVE');
  await waitOk(
    'AAVE supply 50 wstETH',
    await wallet.writeContract({
      address: CONTRACTS.AAVE_V3_POOL,
      abi: AAVE_POOL_ABI,
      functionName: 'supply',
      args: [TOKEN_ADDRESSES.wstETH, parseUnits('50', DEC.wstETH), me, 0],
    })
  );
  await waitOk(
    'AAVE supply 50000 USDC',
    await wallet.writeContract({
      address: CONTRACTS.AAVE_V3_POOL,
      abi: AAVE_POOL_ABI,
      functionName: 'supply',
      args: [TOKEN_ADDRESSES.USDC, parseUnits('50000', DEC.USDC), me, 0],
    })
  );
  await waitOk(
    'AAVE borrow 80000 USDT',
    await wallet.writeContract({
      address: CONTRACTS.AAVE_V3_POOL,
      abi: AAVE_POOL_ABI,
      functionName: 'borrow',
      args: [TOKEN_ADDRESSES.USDT, parseUnits('80000', DEC.USDT), 2n, 0, me],
    })
  );
  // Top up idle USDT just above the 80k debt so a "repay all" (maxUint256) can
  // clear the debt INCLUDING accrued interest with no dust left behind (D-012
  // review C1). Without this buffer, repay caps at the 80k balance and leaves a
  // few wei of debt that then blocks a follow-up "withdraw all" (rank-3).
  await setErc20Balance(TOKEN_ADDRESSES.USDT, me, toHex(parseUnits('80500', DEC.USDT)));

  // 3) Curve WETH/stETH LP (coins: 0=WETH, 1=stETH).
  await approve(TOKEN_ADDRESSES.WETH, CONTRACTS.CURVE_WSTETH_POOL, 'WETH->Curve');
  await approve(TOKEN_ADDRESSES.stETH, CONTRACTS.CURVE_WSTETH_POOL, 'stETH->Curve');
  const curveAmounts: readonly [bigint, bigint] = [
    parseUnits('14', DEC.WETH),
    parseUnits('14', DEC.stETH),
  ];
  const expectedLp = await publicClient.readContract({
    address: CONTRACTS.CURVE_WSTETH_POOL,
    abi: CURVE_POOL_ABI,
    functionName: 'calc_token_amount',
    args: [curveAmounts, true],
  });
  await waitOk(
    'Curve add_liquidity 14 WETH + 14 stETH',
    await wallet.writeContract({
      address: CONTRACTS.CURVE_WSTETH_POOL,
      abi: CURVE_POOL_ABI,
      functionName: 'add_liquidity',
      args: [curveAmounts, (expectedLp * 99n) / 100n],
    })
  );

  // 4) Uniswap V3 USDC/WETH mint (wide range), idle fallback on failure.
  try {
    const slot0 = await publicClient.readContract({
      address: CONTRACTS.UNIV3_POOL_USDC_WETH_500,
      abi: UNIV3_POOL_ABI,
      functionName: 'slot0',
    });
    const tick = Number(slot0[1]);
    const spacing = 10; // fee 500
    const lower = Math.floor((tick - 10000) / spacing) * spacing;
    const upper = Math.ceil((tick + 10000) / spacing) * spacing;
    await approve(TOKEN_ADDRESSES.USDC, CONTRACTS.UNIV3_POSITION_MANAGER, 'USDC->UniV3');
    await approve(TOKEN_ADDRESSES.WETH, CONTRACTS.UNIV3_POSITION_MANAGER, 'WETH->UniV3');
    await waitOk(
      'UniV3 mint USDC/WETH',
      await wallet.writeContract({
        address: CONTRACTS.UNIV3_POSITION_MANAGER,
        abi: UNIV3_NPM_ABI,
        functionName: 'mint',
        args: [
          {
            token0: TOKEN_ADDRESSES.USDC,
            token1: TOKEN_ADDRESSES.WETH,
            fee: 500,
            tickLower: lower,
            tickUpper: upper,
            amount0Desired: parseUnits('80000', DEC.USDC),
            amount1Desired: parseUnits('24', DEC.WETH),
            amount0Min: 0n,
            amount1Min: 0n,
            recipient: me,
            deadline: BigInt(Math.floor(Date.now() / 1000) + 3600),
          },
        ],
      })
    );
  } catch (err) {
    logger.warn('setup', `UniV3 mint failed — falling back to idle USDC/WETH holdings: ${String(err)}`);
  }

  // 5) Pre-approve execution-time spenders. D-005 originally pre-approved ALL
  // spenders; on the free Tenderly tier (20-block cap) we trim the 2 swap-router
  // approvals to leave block headroom for actually executing the golden path
  // (D-012). The golden rank-1 (repay + remove_liquidity) needs none of them.
  // Only the USDT->AAVE(repay) approval is kept; buildExecution's allowance
  // check auto-inserts a SwapRouter approve at execution time if a swap strategy
  // (rank-2/3 / slashing) ever needs one.
  await approve(TOKEN_ADDRESSES.USDT, CONTRACTS.AAVE_V3_POOL, 'USDT->AAVE(repay)');

  logger.info('setup', 'done. Run `pnpm testnet:verify` to check positions.');
}

main().catch((err) => {
  logger.error('setup', `failed: ${String(err)}`);
  process.exit(1);
});
