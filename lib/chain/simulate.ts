/**
 * Pre-sign simulation of a strategy's transactions (D-006).
 *
 * Tries a stateful tenderly_simulateBundle and reports real gas + asset changes.
 * The degrade chain is NON-BLOCKING: any infra failure/timeout falls back to the
 * strategy's own estimates (mode: 'estimated') so the user can still sign — the
 * golden path never breaks because simulation is flaky. Only a simulation that
 * SUCCEEDS and shows a reverting tx returns ok:false (a real strategy problem).
 */
import { toHex, formatUnits, type Address } from 'viem';
import { simulateBundle, type TenderlySimTx, type TenderlySimResult } from './tenderly';
import { PRICE_USD } from './prices';
import { logger } from '@/lib/logger';
import type { Strategy } from '@/lib/types';
import { addressToSymbol, TOKEN_DECIMALS } from './tokens';
import type { TransactionRequest } from './actions/types';

const SIM_TIMEOUT_MS = 8_000;
const GAS_PRICE_GWEI = 25; // demo-grade fixed gas price for the USD estimate
const SIM_GAS_LIMIT = toHex(5_000_000); // generous per-tx gas so sim doesn't OOG

export interface SimulatedTx {
  label: string;
  action: string;
  to: Address;
  data: string; // calldata hex — lets the frontend sign these exact txs (T3.3)
  value: string; // stringified bigint (API-serializable)
  gasUsed?: string;
}
export interface AssetChange {
  symbol: string;
  amount: string;
  dollarValue?: string;
  direction: 'in' | 'out';
}
export interface SimulationResult {
  ok: boolean; // false ONLY when simulation proved a revert
  mode: 'simulated' | 'estimated';
  txs: SimulatedTx[];
  totalGasUnits: number; // REAL gas units from the sim (0 in estimated mode)
  totalGasUsd: number; // estimate: totalGasUnits × gasPriceGwei (NOT a measured fee)
  gasPriceGwei: number; // the assumed gas price behind totalGasUsd (demo-grade)
  assetChanges: AssetChange[];
  error?: string;
  failedStep?: number; // 0-based index of the reverting tx
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`simulation timed out after ${ms}ms`)), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

function toGasUnits(g: TenderlySimResult['gasUsed']): number {
  if (g === undefined) return 0;
  if (typeof g === 'number') return g;
  if (typeof g === 'string') return g.startsWith('0x') ? Number(BigInt(g)) : Number(g);
  return 0;
}

function gasUnitsToUsd(units: number): number {
  const eth = (units * GAS_PRICE_GWEI) / 1e9; // gwei → ETH
  return eth * (PRICE_USD.WETH ?? 0);
}

function baseTxs(txs: TransactionRequest[]): SimulatedTx[] {
  return txs.map((t) => ({
    label: t.label,
    action: t.action,
    to: t.to,
    data: t.data,
    value: t.value.toString(),
  }));
}

function estimated(txs: TransactionRequest[], strategy: Strategy): SimulationResult {
  return {
    ok: true,
    mode: 'estimated',
    txs: baseTxs(txs),
    totalGasUnits: 0,
    totalGasUsd: strategy.estimated_gas_usd,
    gasPriceGwei: GAS_PRICE_GWEI,
    assetChanges: [],
  };
}

/** Human-readable amount: prefer Tenderly's `amount`, else format rawAmount by decimals. */
function humanAmount(c: { amount?: string; rawAmount?: string }, decimals: number): string {
  if (c.amount != null) return c.amount;
  if (c.rawAmount != null) {
    try {
      return formatUnits(BigInt(c.rawAmount), decimals);
    } catch {
      return c.rawAmount;
    }
  }
  return '0';
}

/**
 * Wallet-relevant, signed asset deltas. Only known tokens (resolvable via
 * addressToSymbol) are surfaced — internal aToken/LP/debt-token transfers are
 * dropped as noise — and amounts are always decimal-normalized (R2).
 */
function normalizeAssetChanges(results: TenderlySimResult[], wallet: Address): AssetChange[] {
  const w = wallet.toLowerCase();
  const out: AssetChange[] = [];
  for (const r of results) {
    for (const c of r.assetChanges ?? []) {
      const fromW = c.from?.toLowerCase() === w;
      const toW = c.to?.toLowerCase() === w;
      if (!fromW && !toW) continue;
      const symbol = c.assetInfo?.contractAddress
        ? addressToSymbol(c.assetInfo.contractAddress)
        : undefined;
      if (!symbol) continue; // skip internal/unknown tokens (aTokens, Curve LP, debt tokens)
      out.push({
        symbol,
        amount: humanAmount(c, c.assetInfo?.decimals ?? TOKEN_DECIMALS[symbol]),
        dollarValue: c.dollarValue,
        direction: toW ? 'in' : 'out',
      });
    }
  }
  return out;
}

export async function simulateStrategyTxs(
  txs: TransactionRequest[],
  wallet: Address,
  strategy: Strategy
): Promise<SimulationResult> {
  if (txs.length === 0) {
    return {
      ok: true,
      mode: 'estimated',
      txs: [],
      totalGasUnits: 0,
      totalGasUsd: 0,
      gasPriceGwei: GAS_PRICE_GWEI,
      assetChanges: [],
    };
  }

  const simTxs: TenderlySimTx[] = txs.map((t) => ({
    from: wallet,
    to: t.to,
    gas: SIM_GAS_LIMIT,
    value: toHex(t.value),
    data: t.data,
  }));

  let results: TenderlySimResult[];
  try {
    results = await withTimeout(simulateBundle(simTxs), SIM_TIMEOUT_MS);
  } catch (err) {
    logger.warn('simulate', `bundle failed, degrading to estimates: ${String(err)}`);
    return estimated(txs, strategy);
  }

  if (!Array.isArray(results) || results.length !== txs.length) {
    logger.warn('simulate', `unexpected result shape (len ${results?.length}), degrading to estimates`);
    return estimated(txs, strategy);
  }

  // Real revert in a successfully-run simulation → surface it (user should not sign).
  // Probed: Tenderly returns status:false on revert, status:true on success. We
  // gate on `!== true` so a malformed/partial result missing `status` is treated
  // as a failure (fail-safe) rather than silently passing a reverting tx.
  const failedStep = results.findIndex((r) => r.status !== true);
  if (failedStep >= 0) {
    const r = results[failedStep];
    const reason = r.error ?? r.errorMessage ?? 'transaction reverted';
    return {
      ok: false,
      mode: 'simulated',
      txs: baseTxs(txs),
      totalGasUnits: 0,
      totalGasUsd: 0,
      gasPriceGwei: GAS_PRICE_GWEI,
      assetChanges: [],
      error: `step ${failedStep + 1} (${txs[failedStep].action}) would revert: ${reason}`,
      failedStep,
    };
  }

  const totalGasUnits = results.reduce((sum, r) => sum + toGasUnits(r.gasUsed), 0);
  const simulatedTxs: SimulatedTx[] = txs.map((t, i) => ({
    label: t.label,
    action: t.action,
    to: t.to,
    data: t.data,
    value: t.value.toString(),
    gasUsed: String(toGasUnits(results[i].gasUsed)),
  }));

  return {
    ok: true,
    mode: 'simulated',
    txs: simulatedTxs,
    totalGasUnits,
    totalGasUsd: totalGasUnits > 0 ? gasUnitsToUsd(totalGasUnits) : strategy.estimated_gas_usd,
    gasPriceGwei: GAS_PRICE_GWEI,
    assetChanges: normalizeAssetChanges(results, wallet),
  };
}
