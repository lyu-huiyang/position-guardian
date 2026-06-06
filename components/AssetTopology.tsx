'use client';

import { useMemo } from 'react';
import {
  ReactFlow,
  Background,
  Handle,
  Position,
  type Node,
  type Edge,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { cn } from '@/lib/utils';
import { usd, shortAddr } from '@/lib/format';
import { protocolLabel } from '@/lib/labels';
import type { WalletPositions, Position as Pos, TokenSymbol } from '@/lib/types';

interface ProtocolNodeData extends Record<string, unknown> {
  label: string;
  tokens: TokenSymbol[];
  valueUsd: number;
  highlighted: boolean;
}
interface WalletNodeData extends Record<string, unknown> {
  addr: string;
  totalUsd: number;
}

/** Tokens a position is exposed to (drives event highlighting). */
function positionTokens(p: Pos): TokenSymbol[] {
  if (p.type === 'lending') return [...p.supplied, ...p.borrowed].map((t) => t.symbol);
  if (p.type === 'lp_v2') return Object.keys(p.composition) as TokenSymbol[];
  return [p.token0, p.token1];
}

function positionValue(p: Pos): number {
  return p.type === 'lp_v3' ? p.liquidity_usd : p.value_usd;
}

function WalletNode({ data }: NodeProps) {
  const d = data as unknown as WalletNodeData;
  return (
    <div className="rounded-xl border border-sky-500/50 bg-sky-500/10 px-4 py-3 text-center shadow">
      <Handle type="source" position={Position.Right} className="!bg-muted-foreground/60" />
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground">钱包</div>
      <div className="font-mono text-xs">{shortAddr(d.addr)}</div>
      <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums">{usd(d.totalUsd)}</div>
    </div>
  );
}

function ProtocolNode({ data }: NodeProps) {
  const d = data as unknown as ProtocolNodeData;
  return (
    <div
      className={cn(
        'min-w-[150px] rounded-lg border bg-card px-3 py-2 shadow transition-colors',
        d.highlighted ? 'border-red-500/70 bg-red-500/10 ring-1 ring-red-500/40' : 'border-border'
      )}
    >
      <Handle type="target" position={Position.Left} className="!bg-muted-foreground/60" />
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{d.label}</span>
        {d.highlighted && <span className="text-[10px] font-semibold text-red-400">受影响</span>}
      </div>
      <div className="mt-1 flex flex-wrap gap-1">
        {d.tokens.map((t) => (
          <span key={t} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            {t}
          </span>
        ))}
      </div>
      <div className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">{usd(d.valueUsd)}</div>
    </div>
  );
}

const nodeTypes = { wallet: WalletNode, protocol: ProtocolNode };

export function AssetTopology({
  positions,
  affectedTokens,
}: {
  positions: WalletPositions;
  affectedTokens?: TokenSymbol[];
}) {
  const { nodes, edges } = useMemo(() => {
    const ps = positions.positions;
    const gapY = 130;
    const walletY = ((ps.length - 1) * gapY) / 2;

    const walletNode: Node = {
      id: 'wallet',
      type: 'wallet',
      position: { x: 0, y: walletY },
      data: { addr: positions.wallet, totalUsd: positions.total_value_usd } satisfies WalletNodeData,
      draggable: false,
    };

    const protocolNodes: Node[] = ps.map((p, i) => {
      const tokens = positionTokens(p);
      const highlighted = (affectedTokens ?? []).some((t) => tokens.includes(t));
      return {
        id: p.id,
        type: 'protocol',
        position: { x: 360, y: i * gapY },
        data: { label: protocolLabel(p.protocol), tokens, valueUsd: positionValue(p), highlighted } satisfies ProtocolNodeData,
        draggable: false,
      };
    });

    const protocolEdges: Edge[] = ps.map((p) => {
      const highlighted = (affectedTokens ?? []).some((t) => positionTokens(p).includes(t));
      return {
        id: `e-wallet-${p.id}`,
        source: 'wallet',
        target: p.id,
        animated: highlighted,
        style: { stroke: highlighted ? '#f87171' : '#3f3f46', strokeWidth: highlighted ? 2 : 1 },
      };
    });

    return { nodes: [walletNode, ...protocolNodes], edges: protocolEdges };
  }, [positions, affectedTokens]);

  return (
    <div className="h-[320px] w-full overflow-hidden rounded-xl border border-border bg-card/40">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.2 }}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable={false}
        proOptions={{ hideAttribution: true }}
        colorMode="dark"
      >
        <Background gap={16} color="#27272a" />
      </ReactFlow>
    </div>
  );
}
