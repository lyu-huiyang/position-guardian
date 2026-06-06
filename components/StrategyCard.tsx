import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { usd, pct } from '@/lib/format';
import { protocolLabel, actionLabel, RANK_META } from '@/lib/labels';
import { ExecuteDialog } from './ExecuteDialog';
import type { Strategy, StrategyStep, RiskEventId } from '@/lib/types';

type Params = StrategyStep['params'];

function pctParam(params: Params): string | null {
  for (const k of ['amount_pct_of_debt', 'amount_pct', 'amount_pct_of_supplied', 'amount_pct_of_balance']) {
    const v = params[k];
    if (typeof v === 'number') return `${Math.round(v * 100)}%`;
  }
  return null;
}

function tokenFlow(params: Params): string | null {
  const { from_token, to_token, prefer_token, token } = params;
  if (typeof from_token === 'string' && typeof to_token === 'string') return `${from_token}→${to_token}`;
  if (typeof prefer_token === 'string') return `→${prefer_token}`;
  if (typeof token === 'string') return token;
  return null;
}

export function StrategyCard({
  strategy,
  wallet,
  eventId,
}: {
  strategy: Strategy;
  wallet: string;
  eventId: RiskEventId;
}) {
  const meta = RANK_META[strategy.rank] ?? RANK_META[1];
  return (
    <Card className={cn('flex flex-col border-l-4', meta.accent)}>
      <CardHeader className="space-y-2 pb-3">
        <div className="flex items-center justify-between gap-2">
          <Badge variant="outline" className={cn('text-xs font-normal', meta.badge)}>
            rank {strategy.rank} · {meta.label}
          </Badge>
          <div className="text-right">
            <div className="font-mono text-lg font-bold tabular-nums leading-none">
              {pct(strategy.expected_value_preserved_pct)}
            </div>
            <div className="text-[10px] uppercase tracking-wide text-muted-foreground">保值率</div>
          </div>
        </div>
        <div className="text-sm font-medium">{strategy.name}</div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3 text-sm">
        <p className="text-muted-foreground">{strategy.rationale}</p>

        <div className="flex gap-4 font-mono text-xs tabular-nums text-muted-foreground">
          <span>gas ≈ {usd(strategy.estimated_gas_usd)}</span>
          <span>~{strategy.estimated_execution_time_sec}s</span>
        </div>

        {strategy.risk_warning && (
          <p className="rounded-md border border-amber-400/30 bg-amber-400/5 p-2 text-xs text-amber-300/90">
            {strategy.risk_warning}
          </p>
        )}

        <details className="group">
          <summary className="cursor-pointer list-none text-xs font-medium text-muted-foreground hover:text-foreground">
            执行步骤（{strategy.steps.length}）
            <span className="ml-1 inline-block transition-transform group-open:rotate-90">›</span>
          </summary>
          <ol className="mt-2 space-y-2">
            {strategy.steps.map((s) => {
              const flow = tokenFlow(s.params);
              const p = pctParam(s.params);
              return (
                <li key={s.step} className="border-l border-border pl-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-medium">
                      {s.step}. {actionLabel(s.action)} · {protocolLabel(s.protocol)}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {[p, flow].filter(Boolean).join(' ')}
                    </span>
                  </div>
                  <div className="text-xs text-muted-foreground">{s.expected_outcome}</div>
                </li>
              );
            })}
            {strategy.steps.length === 0 && (
              <li className="text-xs text-muted-foreground">无需链上操作（无敞口）</li>
            )}
          </ol>
        </details>

        <div className="mt-auto pt-1">
          <ExecuteDialog wallet={wallet} eventId={eventId} strategy={strategy} />
        </div>
      </CardContent>
    </Card>
  );
}
