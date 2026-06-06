import { StrategyCard } from './StrategyCard';
import { ReasoningPanel } from './ReasoningPanel';
import type { StrategyMeta } from '@/lib/hooks/useTriggerEvent';
import type { StrategyMatrixEntry } from '@/lib/types';

export function StrategyMatrixView({
  entry,
  wallet,
  meta,
  generatedAt,
}: {
  entry: StrategyMatrixEntry;
  wallet: string;
  meta: StrategyMeta | null;
  generatedAt: number;
}) {
  const strategies = [...entry.strategies].sort((a, b) => a.rank - b.rank);
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">AI 避险策略</h2>
        <span className="text-xs text-muted-foreground">从稳健到激进 · 共 {strategies.length} 套</span>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {strategies.map((s) => (
          <StrategyCard key={s.rank} strategy={s} wallet={wallet} eventId={entry.event_id} />
        ))}
      </div>
      <ReasoningPanel entry={entry} meta={meta} generatedAt={generatedAt} />
    </section>
  );
}
