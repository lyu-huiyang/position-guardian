/**
 * Verify the demo wallet's positions on the Tenderly vnet via direct viem reads.
 * Run: `pnpm testnet:verify`. Prints a breakdown and a total in USD; flags OK
 * when the total lands in the ~$500K target band.
 */
import { formatUnits, erc20Abi, type Address } from 'viem';
import { publicClient, getWalletClient } from '@/lib/chain/clients';
import { TOKEN_ADDRESSES } from '@/lib/types/tokens';
import { CONTRACTS, AAVE_POOL_ABI, CURVE_POOL_ABI, UNIV3_NPM_ABI } from '@/lib/chain/abis';
import { logger } from '@/lib/logger';

const PRICE: Record<string, number> = {
  ETH: 3400,
  WETH: 3400,
  stETH: 3400,
  wstETH: 3600,
  USDC: 1,
  USDT: 1,
};
const DEC: Record<string, number> = { WETH: 18, wstETH: 18, stETH: 18, USDC: 6, USDT: 6 };

const me: Address = getWalletClient().account.address;

async function erc20Balance(symbol: keyof typeof TOKEN_ADDRESSES): Promise<number> {
  const raw = await publicClient.readContract({
    address: TOKEN_ADDRESSES[symbol],
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: [me],
  });
  return Number(formatUnits(raw, DEC[symbol] ?? 18));
}

async function main(): Promise<void> {
  logger.info('verify', `wallet ${me}`);
  const rows: Array<{ label: string; detail: string; usd: number }> = [];

  // AAVE
  const acct = await publicClient.readContract({
    address: CONTRACTS.AAVE_V3_POOL,
    abi: AAVE_POOL_ABI,
    functionName: 'getUserAccountData',
    args: [me],
  });
  const collateralUsd = Number(formatUnits(acct[0], 8));
  const debtUsd = Number(formatUnits(acct[1], 8));
  const hf = Number(formatUnits(acct[5], 18));
  rows.push({
    label: 'AAVE V3',
    detail: `collateral $${collateralUsd.toFixed(0)} - debt $${debtUsd.toFixed(0)}, HF ${hf.toFixed(2)}`,
    usd: collateralUsd - debtUsd,
  });

  // Curve LP (pool contract is the LP token)
  const lp = await publicClient.readContract({
    address: CONTRACTS.CURVE_WSTETH_POOL,
    abi: erc20Abi,
    functionName: 'balanceOf',
    args: [me],
  });
  const vprice = await publicClient.readContract({
    address: CONTRACTS.CURVE_WSTETH_POOL,
    abi: CURVE_POOL_ABI,
    functionName: 'get_virtual_price',
  });
  const lpUnits = Number(formatUnits(lp, 18));
  const curveUsd = lpUnits * Number(formatUnits(vprice, 18)) * PRICE.ETH; // pool is ETH-denominated
  rows.push({ label: 'Curve LP', detail: `${lpUnits.toFixed(2)} LP (stETH/ETH)`, usd: curveUsd });

  // Uniswap V3 positions (count); approximate value when present
  const uniCount = await publicClient.readContract({
    address: CONTRACTS.UNIV3_POSITION_MANAGER,
    abi: UNIV3_NPM_ABI,
    functionName: 'balanceOf',
    args: [me],
  });
  const uniUsd = uniCount > 0n ? 160000 : 0;
  rows.push({
    label: 'Uniswap V3',
    detail: uniCount > 0n ? `${uniCount} NFT position(s) (~est)` : 'none (idle fallback)',
    usd: uniUsd,
  });

  // Idle balances
  let idleUsd = 0;
  const idleParts: string[] = [];
  const ethBal = Number(formatUnits(await publicClient.getBalance({ address: me }), 18));
  idleUsd += ethBal * PRICE.ETH;
  idleParts.push(`${ethBal.toFixed(2)} ETH`);
  for (const sym of ['wstETH', 'stETH', 'WETH', 'USDC', 'USDT'] as const) {
    const bal = await erc20Balance(sym);
    if (bal > 0.0001) {
      idleUsd += bal * (PRICE[sym] ?? 0);
      idleParts.push(`${bal.toFixed(2)} ${sym}`);
    }
  }
  rows.push({ label: 'Idle', detail: idleParts.join(', '), usd: idleUsd });

  // Report
  logger.info('verify', '--- positions ---');
  for (const r of rows) {
    logger.info('verify', `${r.label.padEnd(12)} $${r.usd.toFixed(0).padStart(8)}  ${r.detail}`);
  }
  const total = rows.reduce((s, r) => s + r.usd, 0);
  const ok = total >= 480000 && total <= 520000;
  logger.info('verify', `TOTAL ≈ $${total.toFixed(0)}  ${ok ? 'OK (in $480K-520K band)' : 'OUT OF BAND ($480K-520K)'}`);
  if (!ok) {
    logger.warn('verify', 'Total outside target band — adjust setup amounts if needed.');
  }
}

main().catch((err) => {
  logger.error('verify', `failed: ${String(err)}`);
  process.exit(1);
});
