'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import type { StrategyMeta } from '@/lib/hooks/useTriggerEvent';

const STEP_MS = 1250; // 4 steps × 1250ms ≈ 5s reasoning animation

/**
 * Replay animation that frames the (already cached, real) AI output as a ~3s
 * staged "Agent reasoning" pass. Zero LLM on the demo path (D-007) — the
 * model/token/ms shown come from prewarm metadata. When the steps finish it
 * does NOT auto-reveal; the presenter clicks "展开" to disclose the strategies
 * on cue (onComplete).
 */
export function AgentReasoningProgress({
  meta,
  onComplete,
}: {
  meta: StrategyMeta | null;
  onComplete: () => void;
}) {
  const steps = [
    '读取链上仓位',
    `调用 Claude（${meta?.model ?? 'claude-opus-4-8'}）`,
    '生成 3 档避险策略',
    '校验 tool_use 输出',
  ];
  const [done, setDone] = useState(0); // number of completed steps
  const complete = done >= steps.length;

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (let i = 1; i <= steps.length; i++) {
      timers.push(setTimeout(() => setDone(i), i * STEP_MS));
    }
    return () => timers.forEach(clearTimeout);
    // Run once on mount; parent remounts via `key` to replay for a new event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className="space-y-3 rounded-lg border border-border bg-card/40 p-4">
      <div className="flex items-center gap-2 text-sm font-medium">
        {complete ? (
          <>
            <span className="text-emerald-400">✓</span>
            推理完成
          </>
        ) : (
          <>
            <span className="h-2 w-2 animate-pulse rounded-full bg-sky-400" />
            Agent 推理中…
          </>
        )}
      </div>

      <ol className="space-y-2">
        {steps.map((label, i) => {
          const status = i < done ? 'done' : i === done ? 'active' : 'pending';
          return (
            <li key={i} className="flex items-center gap-2 text-sm">
              <span
                className={cn(
                  'h-2 w-2 shrink-0 rounded-full',
                  status === 'done' && 'bg-emerald-400',
                  status === 'active' && 'animate-pulse bg-amber-400',
                  status === 'pending' && 'bg-muted-foreground/40'
                )}
              />
              <span className={cn(status === 'pending' ? 'text-muted-foreground/60' : 'text-foreground')}>
                {label}
              </span>
            </li>
          );
        })}
      </ol>

      {complete && (
        <div className="space-y-3 pt-1">
          {meta && (
            <div className="flex flex-wrap gap-1.5">
              <Chip>model: {meta.model}</Chip>
              <Chip>
                tokens in {meta.usage.input} / out {meta.usage.output}
              </Chip>
              <Chip>{meta.ms}ms</Chip>
            </div>
          )}
          <button
            onClick={onComplete}
            className="w-full rounded-md border border-sky-500/40 bg-sky-500/10 py-2 text-sm font-medium text-sky-300 transition-colors hover:bg-sky-500/20"
          >
            展开 3 套避险策略 →
          </button>
        </div>
      )}
    </section>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
      {children}
    </span>
  );
}
