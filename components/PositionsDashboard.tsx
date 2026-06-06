import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { PositionCard } from './PositionCard';
import { usd, tokenAmt, shortAddr } from '@/lib/format';
import type { WalletPositions } from '@/lib/types';

export function PositionsDashboard({ data }: { data: WalletPositions }) {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            总资产价值
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end justify-between gap-2">
          <span className="font-mono text-3xl font-bold tabular-nums">{usd(data.total_value_usd)}</span>
          <span className="text-sm text-muted-foreground">
            {data.positions.length} 个仓位 · <span className="font-mono">{shortAddr(data.wallet)}</span>
          </span>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        {data.positions.map((p) => (
          <PositionCard key={p.id} position={p} />
        ))}
      </div>

      {data.idle_balances.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">闲置余额</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-sm tabular-nums">
            {data.idle_balances.map((b) => (
              <span key={b.symbol}>
                {tokenAmt(b.amount)} <span className="text-muted-foreground">{b.symbol}</span>
              </span>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
