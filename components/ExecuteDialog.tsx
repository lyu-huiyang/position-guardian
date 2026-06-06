'use client';

import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Address, Hex } from 'viem';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { usd, explorerTxUrl } from '@/lib/format';
import { RANK_META } from '@/lib/labels';
import { useSimulateStrategy } from '@/lib/hooks/useSimulateStrategy';
import { useExecuteStrategy, type ExecStepStatus } from '@/lib/hooks/useExecuteStrategy';
import { useRecordExecution } from '@/lib/hooks/useRecordExecution';
import { fireTelegram } from '@/lib/notify/fireTelegram';
import type { Strategy, RiskEventId, StrategyAction } from '@/lib/types';
import type { TransactionRequest } from '@/lib/chain/actions/types';

const STATUS_DOT: Record<ExecStepStatus, string> = {
  pending: 'bg-muted-foreground/40',
  sending: 'bg-amber-400 animate-pulse',
  confirmed: 'bg-emerald-400',
  failed: 'bg-red-400',
};

export function ExecuteDialog({
  wallet,
  eventId,
  strategy,
}: {
  wallet: string;
  eventId: RiskEventId;
  strategy: Strategy;
}) {
  const [open, setOpen] = useState(false);
  const sim = useSimulateStrategy();
  const exec = useExecuteStrategy();
  const record = useRecordExecution();
  const queryClient = useQueryClient();
  const meta = RANK_META[strategy.rank] ?? RANK_META[1];

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      sim.reset();
      exec.reset();
      sim.mutate({ wallet, strategy });
    }
  };

  const onConfirm = async () => {
    if (!sim.data) return;
    const txs: TransactionRequest[] = sim.data.txs.map((t) => ({
      to: t.to as Address,
      data: t.data as Hex,
      value: BigInt(t.value || '0'),
      label: t.label,
      action: t.action as StrategyAction | 'approve',
    }));
    const result = await exec.execute(txs);
    record.mutate({
      wallet,
      event_id: eventId,
      strategy_rank: strategy.rank,
      steps: strategy.steps,
      tx_hashes: result.txHashes,
      status: result.status,
    });
    if (result.status === 'success') {
      // On-chain balances changed → refresh the positions dashboard.
      queryClient.invalidateQueries({ queryKey: ['positions'] });
      // Fire-and-forget Telegram hedge-confirmation (side channel, fail-silent).
      const firstTxHash = result.txHashes[0];
      if (firstTxHash) {
        fireTelegram({
          kind: 'confirm',
          strategyName: strategy.name,
          rank: strategy.rank,
          txCount: result.txHashes.length,
          firstTxHash,
          explorerUrl: explorerTxUrl(firstTxHash) ?? '',
        });
      }
    }
  };

  const finished = exec.status === 'success' || exec.status === 'failed';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button className="w-full" size="sm">
          执行此方案
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Badge variant="outline" className={cn('text-xs font-normal', meta.badge)}>
              rank {strategy.rank} · {meta.label}
            </Badge>
            {strategy.name}
          </DialogTitle>
          <DialogDescription>签名前预演交易；逐笔由你的钱包签名上链。</DialogDescription>
        </DialogHeader>

        {/* Simulating */}
        {sim.isPending && <p className="py-6 text-center text-sm text-muted-foreground">Agent 正在预演交易…</p>}
        {sim.isError && (
          <p className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
            预演失败：{sim.error.message}
          </p>
        )}

        {/* Preview (before signing) */}
        {sim.data && exec.status === 'idle' && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">预演来源</span>
              <Badge variant="outline" className="text-xs">
                {sim.data.mode === 'simulated' ? 'Tenderly 真实模拟' : '策略估算（模拟不可用）'}
              </Badge>
            </div>

            {sim.data.assetChanges.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">预期资产变化</div>
                {sim.data.assetChanges.map((a, i) => (
                  <div key={i} className="flex justify-between font-mono text-xs tabular-nums">
                    <span className={a.direction === 'in' ? 'text-emerald-400' : 'text-amber-400'}>
                      {a.direction === 'in' ? '+ 收到' : '− 付出'} {a.amount} {a.symbol}
                    </span>
                    <span className="text-muted-foreground">{a.dollarValue ? usd(Number(a.dollarValue)) : ''}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-between text-xs">
              <span className="text-muted-foreground">预估 gas</span>
              <span className="font-mono tabular-nums">
                ≈ {usd(sim.data.totalGasUsd)}{' '}
                <span className="text-muted-foreground">@{sim.data.gasPriceGwei}gwei 估算</span>
              </span>
            </div>

            <div className="space-y-1">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">
                交易步骤（{sim.data.txs.length}）
              </div>
              <ol className="space-y-1">
                {sim.data.txs.map((t, i) => (
                  <li key={i} className="flex gap-2 text-xs">
                    <span className="text-muted-foreground">{i + 1}.</span>
                    <span>{t.label}</span>
                  </li>
                ))}
              </ol>
            </div>

            {!sim.data.ok && (
              <p className="rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
                模拟显示该方案会失败{sim.data.failedStep !== undefined ? `（第 ${sim.data.failedStep + 1} 步）` : ''}：
                {sim.data.error}。已禁用签名。
              </p>
            )}
          </div>
        )}

        {/* Executing / finished progress */}
        {exec.status !== 'idle' && (
          <div className="space-y-2 text-sm">
            <div className="text-xs uppercase tracking-wide text-muted-foreground">执行进度</div>
            {exec.steps.map((s, i) => (
              <div key={i} className="flex items-center gap-2">
                <span className={cn('h-2 w-2 shrink-0 rounded-full', STATUS_DOT[s.status])} />
                <span className="flex-1 text-xs">{s.label}</span>
                {s.hash &&
                  (explorerTxUrl(s.hash) ? (
                    <a
                      href={explorerTxUrl(s.hash)}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-[11px] text-sky-400 underline-offset-2 hover:underline"
                    >
                      {s.hash.slice(0, 10)}↗
                    </a>
                  ) : (
                    <span className="font-mono text-[11px] text-muted-foreground">{s.hash.slice(0, 10)}</span>
                  ))}
              </div>
            ))}
            {exec.status === 'success' && <p className="pt-1 text-xs text-emerald-400">执行完成，全部交易已上链。</p>}
            {exec.status === 'failed' && (
              <div className="pt-1 text-xs text-red-400">
                <p>执行失败，已停在失败步骤；其余交易未发送。</p>
                {exec.error && <p className="mt-1 break-all text-red-400/80">{exec.error}</p>}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          {sim.data && exec.status === 'idle' && (
            <Button onClick={onConfirm} disabled={!sim.data.ok}>
              确认并签名（{sim.data.txs.length} 笔）
            </Button>
          )}
          {finished && (
            <Button variant="outline" onClick={() => handleOpenChange(false)}>
              关闭
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
