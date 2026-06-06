'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { usd, pct } from '@/lib/format';
import { SEVERITY_LABEL, SEVERITY_CLASS } from '@/lib/labels';
import type { StrategyMatrixEntry, RiskEventDef } from '@/lib/types';

export function RiskBriefBanner({
  event,
  entry,
  onReset,
}: {
  event: RiskEventDef;
  entry: StrategyMatrixEntry;
  onReset: () => void;
}) {
  return (
    <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-4">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-red-400">
              风险事件触发
            </span>
            <span className="font-medium">{event.name}</span>
            <Badge variant="outline" className={cn('text-xs', SEVERITY_CLASS[entry.severity])}>
              严重度 {SEVERITY_LABEL[entry.severity]}
            </Badge>
          </div>
          <p className="max-w-3xl text-sm leading-relaxed text-foreground/90">
            {entry.human_readable_brief}
          </p>
          <div className="font-mono text-xs tabular-nums text-muted-foreground">
            受影响敞口 {usd(entry.total_exposure_usd)} · 占总资产 {pct(entry.exposure_pct)} · 仓位{' '}
            {entry.affected_position_ids.join(', ') || '—'}
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={onReset} className="shrink-0">
          重置
        </Button>
      </div>
    </div>
  );
}
