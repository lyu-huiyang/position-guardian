'use client';

import { useState } from 'react';
import { useAccount } from 'wagmi';
import { AppHeader } from '@/components/AppHeader';
import { PositionsDashboard } from '@/components/PositionsDashboard';
import { AssetTopology } from '@/components/AssetTopology';
import { AgentReasoningProgress } from '@/components/AgentReasoningProgress';
import { EventTriggerPanel } from '@/components/EventTriggerPanel';
import { fireTelegram } from '@/lib/notify/fireTelegram';
import { RiskBriefBanner } from '@/components/RiskBriefBanner';
import { StrategyMatrixView } from '@/components/StrategyMatrixView';
import { WalletEmptyState } from '@/components/WalletEmptyState';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { usePositions } from '@/lib/hooks/usePositions';
import type { StrategyMeta } from '@/lib/hooks/useTriggerEvent';
import type { RiskEventDef, StrategyMatrixEntry } from '@/lib/types';

interface ActiveEvent {
  event: RiskEventDef;
  entry: StrategyMatrixEntry;
  meta: StrategyMeta | null;
  generatedAt: number;
}

function LoadingSkeleton() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <Skeleton className="h-3 w-24" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-9 w-48" />
        </CardContent>
      </Card>
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1, 2].map((i) => (
          <Card key={i}>
            <CardHeader className="pb-2">
              <Skeleton className="h-4 w-20" />
            </CardHeader>
            <CardContent className="space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function Page() {
  const { address, isConnected } = useAccount();
  const { data, error, isLoading } = usePositions(address);
  const [active, setActive] = useState<ActiveEvent | null>(null);
  const [analyzing, setAnalyzing] = useState(false);

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-6xl space-y-6 px-6 py-6">
        {!isConnected ? (
          <WalletEmptyState />
        ) : (
          <>
            {active && (
              <RiskBriefBanner
                event={active.event}
                entry={active.entry}
                onReset={() => setActive(null)}
              />
            )}
            {data && (
              <AssetTopology
                positions={data}
                affectedTokens={active?.event.affected_tokens}
                eventName={active?.event.name}
              />
            )}
            <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
              <section className="min-w-0 space-y-6">
                {active && analyzing && (
                  <AgentReasoningProgress
                    key={active.event.id}
                    meta={active.meta}
                    onComplete={() => setAnalyzing(false)}
                  />
                )}
                {active && address && !analyzing && (
                  <div className="animate-in fade-in slide-in-from-top-2 duration-500">
                    <StrategyMatrixView
                      entry={active.entry}
                      wallet={address}
                      meta={active.meta}
                      generatedAt={active.generatedAt}
                    />
                  </div>
                )}
                {isLoading && <LoadingSkeleton />}
                {error && (
                  <Alert variant="destructive">
                    <AlertTitle>读取仓位失败</AlertTitle>
                    <AlertDescription>{error.message}</AlertDescription>
                  </Alert>
                )}
                {data && <PositionsDashboard data={data} />}
              </section>
              <aside>
                {address && (
                  <EventTriggerPanel
                    wallet={address}
                    activeEventId={active?.event.id}
                    onTriggered={(event, result) => {
                      setActive({
                        event,
                        entry: result.entry,
                        meta: result.meta,
                        generatedAt: result.generatedAt,
                      });
                      setAnalyzing(true);
                      // Fire-and-forget Telegram risk alert (side channel, fail-silent).
                      fireTelegram({
                        kind: 'alert',
                        eventName: event.name,
                        severity: result.entry.severity,
                        exposureUsd: result.entry.total_exposure_usd,
                        brief: result.entry.human_readable_brief,
                      });
                    }}
                  />
                )}
              </aside>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
