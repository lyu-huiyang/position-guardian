import type { ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { usd, pct, tokenAmt } from '@/lib/format';
import { protocolLabel } from '@/lib/labels';
import type { Position, LendingPosition, LpV2Position, LpV3Position } from '@/lib/types';

function hfColor(hf: number): string {
  if (hf >= 2) return 'text-emerald-400';
  if (hf >= 1.2) return 'text-amber-400';
  return 'text-red-400';
}

const TYPE_LABEL: Record<Position['type'], string> = {
  lending: '借贷',
  lp_v2: '流动性',
  lp_v3: '流动性 V3',
};

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-mono tabular-nums">{children}</span>
    </div>
  );
}

function tokenList(items: { amount: number; symbol: string }[]): string {
  return items.map((t) => `${tokenAmt(t.amount)} ${t.symbol}`).join(' + ') || '—';
}

function LendingBody({ p }: { p: LendingPosition }) {
  return (
    <>
      <Row label="健康因子">
        <span className={cn('font-semibold', hfColor(p.health_factor))}>
          {p.health_factor >= 999 ? '∞' : p.health_factor.toFixed(2)}
        </span>
        <span className="text-muted-foreground"> · LTV {pct(p.ltv)}</span>
      </Row>
      <Row label="抵押">{tokenList(p.supplied)}</Row>
      <Row label="借款">{tokenList(p.borrowed)}</Row>
      <Row label="净值">{usd(p.value_usd)}</Row>
    </>
  );
}

function LpV2Body({ p }: { p: LpV2Position }) {
  return (
    <>
      <Row label="池">{p.pool_name}</Row>
      <Row label="LP 数量">{tokenAmt(p.lp_token_balance)}</Row>
      <Row label="价值">{usd(p.value_usd)}</Row>
    </>
  );
}

function LpV3Body({ p }: { p: LpV3Position }) {
  return (
    <>
      <Row label="池">
        {p.token0}/{p.token1} · {p.fee_tier / 10000}%
      </Row>
      <Row label="区间">
        <span className={p.in_range ? 'text-emerald-400' : 'text-amber-400'}>
          {p.in_range ? '区间内' : '区间外'}
        </span>
      </Row>
      <Row label="价值">{usd(p.liquidity_usd)}</Row>
    </>
  );
}

export function PositionCard({ position }: { position: Position }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{protocolLabel(position.protocol)}</CardTitle>
        <Badge variant="outline" className="text-xs font-normal">
          {TYPE_LABEL[position.type]}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-1.5 text-sm">
        {position.type === 'lending' && <LendingBody p={position} />}
        {position.type === 'lp_v2' && <LpV2Body p={position} />}
        {position.type === 'lp_v3' && <LpV3Body p={position} />}
      </CardContent>
    </Card>
  );
}
