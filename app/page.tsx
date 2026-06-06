'use client';

import { useAccount } from 'wagmi';
import { AppHeader } from '@/components/AppHeader';
import { PositionsDashboard } from '@/components/PositionsDashboard';
import { EventPanelPlaceholder } from '@/components/EventPanelPlaceholder';
import { WalletEmptyState } from '@/components/WalletEmptyState';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { usePositions } from '@/lib/hooks/usePositions';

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

  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-6xl px-6 py-6">
        {!isConnected ? (
          <WalletEmptyState />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
            <section>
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
              <EventPanelPlaceholder />
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
