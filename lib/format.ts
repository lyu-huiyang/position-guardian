/** Shared display formatters for the UI. Keep all number/address rendering here. */

const USD = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});

/** USD with no decimals, e.g. $446,771. */
export function usd(n: number): string {
  return USD.format(n);
}

/** Fraction (0..1) → percent string, e.g. 0.382 → "38.2%". */
export function pct(n: number, digits = 1): string {
  return `${(n * 100).toFixed(digits)}%`;
}

/** Token amount with sensible precision: more decimals for sub-1 amounts. */
export function tokenAmt(n: number): string {
  const abs = Math.abs(n);
  const digits = abs >= 1000 ? 2 : abs >= 1 ? 4 : 6;
  return n.toLocaleString('en-US', { maximumFractionDigits: digits });
}

/** 0x1234…abcd */
export function shortAddr(addr: string): string {
  return addr.length > 10 ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : addr;
}

/** Tenderly explorer link for a tx hash; '' when the public env is unset. */
export function explorerTxUrl(hash: string): string {
  const base = process.env.NEXT_PUBLIC_TENDERLY_EXPLORER_URL;
  return base ? `${base}/tx/${hash}` : '';
}
