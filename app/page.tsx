'use client';

import { ConnectButton } from '@rainbow-me/rainbowkit';
import { useAccount } from 'wagmi';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ApiResponseSchema, WalletPositionsSchema, type WalletPositions } from '@/lib/types';

export default function Page() {
  const { address, isConnected } = useAccount();

  const {
    data,
    error,
    isLoading,
  } = useQuery({
    queryKey: ['positions', address],
    enabled: Boolean(address),
    queryFn: async (): Promise<WalletPositions> => {
      const res = await fetch(`/api/positions/${address}`);
      const parsed = ApiResponseSchema(WalletPositionsSchema).safeParse(await res.json());
      if (!parsed.success) throw new Error('invalid API response shape');
      if (!parsed.data.ok) throw new Error(parsed.data.error);
      return parsed.data.data;
    },
  });

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Position Guardian</h1>
        <ConnectButton />
      </header>

      {!isConnected && (
        <p className="text-sm text-muted-foreground">
          Connect a wallet on the Tenderly network (chain id 7357) to view your positions.
        </p>
      )}
      {isLoading && <p className="text-sm text-muted-foreground">Loading positions…</p>}
      {error && <p className="text-sm text-red-500">Error: {error.message}</p>}

      {data && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Total value</CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-bold">
              ${Math.round(data.total_value_usd).toLocaleString()}
            </CardContent>
          </Card>

          {data.positions.map((p) => (
            <Card key={p.id}>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">{p.protocol}</CardTitle>
                <Badge variant="secondary">{p.type}</Badge>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                {p.type === 'lending' && (
                  <>
                    <div>
                      HF {p.health_factor.toFixed(2)} · LTV {(p.ltv * 100).toFixed(1)}%
                    </div>
                    <div>
                      Supplied:{' '}
                      {p.supplied.map((s) => `${s.amount.toFixed(2)} ${s.symbol}`).join(', ')}
                    </div>
                    <div>
                      Borrowed:{' '}
                      {p.borrowed.map((b) => `${b.amount.toFixed(2)} ${b.symbol}`).join(', ') || '—'}
                    </div>
                    <div>Net value: ${Math.round(p.value_usd).toLocaleString()}</div>
                  </>
                )}
                {p.type === 'lp_v2' && (
                  <>
                    <div>Pool: {p.pool_name}</div>
                    <div>Value: ${Math.round(p.value_usd).toLocaleString()}</div>
                  </>
                )}
                {p.type === 'lp_v3' && (
                  <>
                    <div>
                      Pool: {p.token0}/{p.token1} {p.fee_tier / 10000}%{' '}
                      {p.in_range ? '(in range)' : '(out of range)'}
                    </div>
                    <div>Value: ${Math.round(p.liquidity_usd).toLocaleString()}</div>
                  </>
                )}
              </CardContent>
            </Card>
          ))}

          {data.idle_balances.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Idle</CardTitle>
              </CardHeader>
              <CardContent className="text-sm">
                {data.idle_balances.map((b) => `${b.amount.toFixed(2)} ${b.symbol}`).join(', ')}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </main>
  );
}
