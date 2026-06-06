/** Friendly display names + styling maps for enum values used across the UI. */
import type { Protocol, StrategyAction, Severity, RiskEventId } from '@/lib/types';

const PROTOCOL_LABELS: Record<Protocol, string> = {
  aave_v3: 'AAVE V3',
  curve: 'Curve',
  uniswap_v3: 'Uniswap V3',
  lido: 'Lido',
};

export function protocolLabel(p: Protocol): string {
  return PROTOCOL_LABELS[p] ?? p;
}

const ACTION_LABELS: Record<StrategyAction, string> = {
  swap: '兑换',
  remove_liquidity: '撤出流动性',
  withdraw: '提取抵押',
  repay: '偿还债务',
};

export function actionLabel(a: StrategyAction): string {
  return ACTION_LABELS[a] ?? a;
}

export const SEVERITY_LABEL: Record<Severity, string> = {
  low: '低',
  medium: '中',
  high: '高',
  critical: '严重',
};

/** Tailwind classes (text + border) per severity, dark-theme tuned. */
export const SEVERITY_CLASS: Record<Severity, string> = {
  low: 'text-muted-foreground border-border',
  medium: 'text-amber-400 border-amber-400/40',
  high: 'text-orange-400 border-orange-400/40',
  critical: 'text-red-400 border-red-400/50',
};

/** Static severity hint shown on the event button BEFORE triggering. The real
 *  severity comes from the triggered StrategyMatrixEntry (wallet-specific). */
export const EVENT_SEVERITY_HINT: Record<RiskEventId, Severity> = {
  evt_wsteth_depeg: 'high',
  evt_usdc_depeg: 'high',
  evt_aave_utilization_spike: 'medium',
  evt_lido_slashing: 'high',
  evt_oracle_deviation: 'high',
};

/** Rank → label + accent classes for the 3 strategy cards. */
export const RANK_META: Record<number, { label: string; accent: string; badge: string }> = {
  1: { label: '稳健', accent: 'border-l-emerald-500', badge: 'text-emerald-400 border-emerald-400/40' },
  2: { label: '中度', accent: 'border-l-amber-500', badge: 'text-amber-400 border-amber-400/40' },
  3: { label: '激进', accent: 'border-l-red-500', badge: 'text-red-400 border-red-400/50' },
};
