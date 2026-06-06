'use client';

import { useMemo, useEffect } from 'react';
import {
  ReactFlow,
  ReactFlowProvider,
  Background,
  Handle,
  Position,
  useReactFlow,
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
interface EventNodeData extends Record<string, unknown> {
  label: string;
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
    <div className="rounded-xl border border-sky-500/50 bg-sky-500/10 px-5 py-4 text-center shadow-lg">
      <Handle type="source" position={Position.Right} className="!bg-muted-foreground/60" />
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">钱包</div>
      <div className="font-mono text-sm">{shortAddr(d.addr)}</div>
      <div className="mt-1 font-mono text-lg font-semibold tabular-nums">{usd(d.totalUsd)}</div>
    </div>
  );
}

function ProtocolNode({ data }: NodeProps) {
  const d = data as unknown as ProtocolNodeData;
  return (
    <div
      className={cn(
        'min-w-[190px] rounded-xl border bg-card px-4 py-3 shadow-lg transition-colors',
        d.highlighted
          ? 'animate-alert-pulse border-red-500/70 bg-red-500/10 ring-1 ring-red-500/40'
          : 'border-border'
      )}
    >
      <Handle type="target" position={Position.Left} className="!bg-muted-foreground/60" />
      <Handle type="source" position={Position.Right} className="!bg-red-400/70" />
      <div className="flex items-center justify-between gap-2">
        <span className="text-base font-medium">{d.label}</span>
        {d.highlighted && <span className="text-[11px] font-semibold text-red-400">受影响</span>}
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {d.tokens.map((t) => (
          <span key={t} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
            {t}
          </span>
        ))}
      </div>
      <div className="mt-1.5 font-mono text-sm tabular-nums text-muted-foreground">{usd(d.valueUsd)}</div>
    </div>
  );
}

function EventNode({ data }: NodeProps) {
  const d = data as unknown as EventNodeData;
  return (
    <div className="animate-alert-pulse max-w-[200px] rounded-xl border border-red-500/70 bg-red-500/15 px-4 py-3 text-center shadow-lg">
      <Handle type="target" position={Position.Left} className="!bg-red-400/70" />
      <div className="text-[11px] uppercase tracking-wide text-red-300/80">风险事件</div>
      <div className="mt-0.5 text-sm font-semibold text-red-200">⚡ {d.label}</div>
    </div>
  );
}

const nodeTypes = { wallet: WalletNode, protocol: ProtocolNode, event: EventNode };

const GAP_Y = 165;
const PROTOCOL_X = 460;
const EVENT_X = 940;

function TopologyFlow({
  positions,
  affectedTokens,
  eventName,
}: {
  positions: WalletPositions;
  affectedTokens?: TokenSymbol[];
  eventName?: string;
}) {
  const { fitView } = useReactFlow();

  const { nodes, edges, focusIds } = useMemo(() => {
    const ps = positions.positions;
    const walletY = ((ps.length - 1) * GAP_Y) / 2;
    const affected = affectedTokens ?? [];

    const walletNode: Node = {
      id: 'wallet',
      type: 'wallet',
      position: { x: 0, y: walletY },
      data: { addr: positions.wallet, totalUsd: positions.total_value_usd } satisfies WalletNodeData,
      draggable: false,
    };

    const affectedYs: number[] = [];
    const protocolNodes: Node[] = ps.map((p, i) => {
      const tokens = positionTokens(p);
      const highlighted = affected.some((t) => tokens.includes(t));
      if (highlighted) affectedYs.push(i * GAP_Y);
      return {
        id: p.id,
        type: 'protocol',
        position: { x: PROTOCOL_X, y: i * GAP_Y },
        data: {
          label: protocolLabel(p.protocol),
          tokens,
          valueUsd: positionValue(p),
          highlighted,
        } satisfies ProtocolNodeData,
        draggable: false,
      };
    });

    const walletEdges: Edge[] = ps.map((p) => {
      const highlighted = affected.some((t) => positionTokens(p).includes(t));
      return {
        id: `e-wallet-${p.id}`,
        source: 'wallet',
        target: p.id,
        animated: highlighted,
        style: { stroke: highlighted ? '#f87171' : '#3f3f46', strokeWidth: highlighted ? 2 : 1 },
      };
    });

    // Event node enters the graph only when an event is active and hits ≥1 position.
    const affectedPositions = ps.filter((p) => affected.some((t) => positionTokens(p).includes(t)));
    const allNodes = [walletNode, ...protocolNodes];
    const allEdges = [...walletEdges];
    let focus: string[] = allNodes.map((n) => n.id);

    if (eventName && affectedPositions.length > 0) {
      const eventY = affectedYs.reduce((a, b) => a + b, 0) / affectedYs.length;
      allNodes.push({
        id: 'event',
        type: 'event',
        position: { x: EVENT_X, y: eventY },
        data: { label: eventName } satisfies EventNodeData,
        draggable: false,
      });
      for (const p of affectedPositions) {
        allEdges.push({
          id: `e-${p.id}-event`,
          source: p.id,
          target: 'event',
          animated: true,
          style: { stroke: '#f87171', strokeWidth: 2 },
        });
      }
      focus = [...affectedPositions.map((p) => p.id), 'event'];
    }

    return { nodes: allNodes, edges: allEdges, focusIds: focus };
  }, [positions, affectedTokens, eventName]);

  // Smoothly refocus the camera on the affected zone (or the whole graph on reset).
  useEffect(() => {
    fitView({ nodes: focusIds.map((id) => ({ id })), duration: 600, padding: 0.25, maxZoom: 1.3 });
  }, [focusIds, fitView]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      fitView
      fitViewOptions={{ padding: 0.2, maxZoom: 1.3 }}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      proOptions={{ hideAttribution: true }}
      colorMode="dark"
    >
      <Background gap={16} color="#27272a" />
    </ReactFlow>
  );
}

export function AssetTopology(props: {
  positions: WalletPositions;
  affectedTokens?: TokenSymbol[];
  eventName?: string;
}) {
  return (
    <div className="h-[460px] w-full overflow-hidden rounded-xl border border-border bg-card/40">
      <ReactFlowProvider>
        <TopologyFlow {...props} />
      </ReactFlowProvider>
    </div>
  );
}
