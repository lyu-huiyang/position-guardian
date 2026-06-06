/** Friendly display names for protocol enum values used across the UI. */
import type { Protocol } from '@/lib/types';

const PROTOCOL_LABELS: Record<Protocol, string> = {
  aave_v3: 'AAVE V3',
  curve: 'Curve',
  uniswap_v3: 'Uniswap V3',
  lido: 'Lido',
};

export function protocolLabel(p: Protocol): string {
  return PROTOCOL_LABELS[p] ?? p;
}
