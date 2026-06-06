'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { SEVERITY_LABEL, SEVERITY_CLASS, EVENT_SEVERITY_HINT } from '@/lib/labels';
import { useEvents } from '@/lib/hooks/useEvents';
import { useTriggerEvent } from '@/lib/hooks/useTriggerEvent';
import type { RiskEventDef, StrategyMatrixEntry } from '@/lib/types';

export function EventTriggerPanel({
  wallet,
  activeEventId,
  onTriggered,
}: {
  wallet: string;
  activeEventId?: string;
  onTriggered: (event: RiskEventDef, entry: StrategyMatrixEntry) => void;
}) {
  const { data: events, isLoading, error } = useEvents();
  const trigger = useTriggerEvent();

  const handleTrigger = (event: RiskEventDef) => {
    trigger.mutate(
      { wallet, eventId: event.id },
      { onSuccess: (entry) => onTriggered(event, entry) }
    );
  };

  const notPrewarmed = trigger.isError && trigger.error.message.includes('prewarm');

  return (
    <Card className="lg:sticky lg:top-20">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">风险事件</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          点击模拟风险事件，即时呈现个性化简报与三套避险策略（策略已由 AI 预生成）。
        </p>

        {isLoading && <p className="text-sm text-muted-foreground">加载事件…</p>}
        {error && <p className="text-sm text-red-400">事件加载失败：{error.message}</p>}

        <div className="space-y-2">
          {events?.map((e) => {
            const isActive = e.id === activeEventId;
            const isPending = trigger.isPending && trigger.variables?.eventId === e.id;
            const sev = EVENT_SEVERITY_HINT[e.id];
            return (
              <button
                key={e.id}
                onClick={() => handleTrigger(e)}
                disabled={trigger.isPending}
                className={cn(
                  'w-full rounded-md border p-3 text-left transition-colors disabled:opacity-60',
                  isActive ? 'border-red-500/50 bg-red-500/10' : 'border-border hover:bg-accent'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{e.name}</span>
                  <Badge variant="outline" className={cn('text-[10px]', SEVERITY_CLASS[sev])}>
                    {SEVERITY_LABEL[sev]}
                  </Badge>
                </div>
                <div className="mt-1 flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                  {e.affected_tokens.join(' · ')}
                  {isPending && <span className="ml-auto not-italic">触发中…</span>}
                </div>
              </button>
            );
          })}
        </div>

        {trigger.isError && (
          <p className="text-xs text-red-400">
            {notPrewarmed
              ? '该钱包尚未预热策略，请先运行 pnpm strategy:prewarm。'
              : `触发失败：${trigger.error.message}`}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
