'use client';

import { STRATEGY_PLANNER_SYSTEM_PROMPT } from '@/lib/strategy/prompt';
import type { StrategyMeta } from '@/lib/hooks/useTriggerEvent';
import type { StrategyMatrixEntry } from '@/lib/types';

const SYSTEM_PROMPT_PREVIEW = STRATEGY_PLANNER_SYSTEM_PROMPT.split('\n').slice(0, 8).join('\n').trim();

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
      {children}
    </span>
  );
}

export function ReasoningPanel({
  entry,
  meta,
  generatedAt,
}: {
  entry: StrategyMatrixEntry;
  meta: StrategyMeta | null;
  generatedAt: number;
}) {
  return (
    <details className="group rounded-lg border border-border bg-card/40">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-2.5 text-sm font-medium text-muted-foreground hover:text-foreground">
        <span className="inline-block transition-transform group-open:rotate-90">›</span>
        AI 推理过程
        <span className="ml-auto text-xs font-normal text-muted-foreground/70">
          策略由 Claude 离线预生成 · tool_use 原始输出
        </span>
      </summary>

      <div className="space-y-4 border-t border-border px-4 py-3">
        <div className="flex flex-wrap gap-1.5">
          {meta ? (
            <>
              <Chip>model: {meta.model}</Chip>
              <Chip>{meta.ms}ms</Chip>
              <Chip>
                tokens in {meta.usage.input} / out {meta.usage.output}
              </Chip>
              <Chip>{meta.attempts} 次调用</Chip>
            </>
          ) : (
            <span className="text-xs text-muted-foreground">本批缓存未含调用元数据（重新预热后可见）</span>
          )}
          <Chip>生成于 {new Date(generatedAt * 1000).toLocaleString()}</Chip>
        </div>

        <div>
          <div className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">System Prompt（节选）</div>
          <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-background/60 p-2 text-[11px] leading-relaxed text-muted-foreground">
            {SYSTEM_PROMPT_PREVIEW}
            {'\n…'}
          </pre>
        </div>

        <div>
          <div className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">
            tool_use 输出（generate_strategy_matrix_entry）
          </div>
          <pre className="max-h-80 overflow-auto rounded-md border border-border bg-background/60 p-2 font-mono text-[11px] leading-relaxed">
            {JSON.stringify(entry, null, 2)}
          </pre>
        </div>
      </div>
    </details>
  );
}
