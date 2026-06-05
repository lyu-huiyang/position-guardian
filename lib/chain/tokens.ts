/**
 * Shared reverse lookup: contract address → TokenSymbol. One source of truth so
 * the position reader and the simulation parser resolve symbols identically when
 * TOKEN_ADDRESSES grows.
 */
import { TOKEN_ADDRESSES, type TokenSymbol } from '@/lib/types';

/** ERC20 decimals for the tokens in scope. */
export const TOKEN_DECIMALS: Record<TokenSymbol, number> = {
  WETH: 18,
  wstETH: 18,
  stETH: 18,
  USDC: 6,
  USDT: 6,
  DAI: 18,
};

const BY_ADDRESS = new Map<string, TokenSymbol>(
  Object.entries(TOKEN_ADDRESSES).map(([sym, addr]) => [addr.toLowerCase(), sym as TokenSymbol])
);

/** Returns the symbol for a known token address, or undefined if unknown. */
export function addressToSymbol(addr: string): TokenSymbol | undefined {
  return BY_ADDRESS.get(addr.toLowerCase());
}

/** Like addressToSymbol but throws on an unknown address (use where a miss is a bug). */
export function symbolForAddress(addr: string): TokenSymbol {
  const sym = addressToSymbol(addr);
  if (!sym) throw new Error(`unknown token address ${addr}`);
  return sym;
}
