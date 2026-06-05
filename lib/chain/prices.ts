/**
 * Fixed approximate USD prices. The demo path must not depend on a live oracle
 * (CLAUDE.md), so positions are valued with these constants. Good enough for a
 * forked-mainnet demo where exact USD figures are not load-bearing.
 */
export const PRICE_USD: Record<string, number> = {
  ETH: 3400,
  WETH: 3400,
  stETH: 3400,
  wstETH: 3600,
  USDC: 1,
  USDT: 1,
  DAI: 1,
};
