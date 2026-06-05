/**
 * execution_history read/write. Mirrors lib/db/positions.ts. Records each
 * completed (or failed) strategy execution so the UI can show history and the
 * demo has an auditable trail of on-chain actions.
 */
import { getDb } from './index';
import type { RiskEventId } from '@/lib/types';
import type { ExecutionStatus } from '@/lib/execution/executePlan';

function now(): number {
  return Math.floor(Date.now() / 1000);
}

export interface RecordExecutionInput {
  wallet: string;
  eventId: RiskEventId;
  rank: number;
  steps: unknown; // the executed strategy's steps (JSON-serializable)
  txHashes: string[];
  status: ExecutionStatus;
}

export interface ExecutionRecord {
  id: number;
  wallet: string;
  eventId: string;
  rank: number;
  steps: unknown;
  txHashes: string[];
  status: string;
  executedAt: number;
}

export function recordExecution(input: RecordExecutionInput): void {
  getDb()
    .prepare(
      `INSERT INTO execution_history
         (wallet, event_id, strategy_rank, steps_json, tx_hashes_json, status, executed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      input.wallet.toLowerCase(),
      input.eventId,
      input.rank,
      JSON.stringify(input.steps),
      JSON.stringify(input.txHashes),
      input.status,
      now()
    );
}

export function getExecutions(wallet: string): ExecutionRecord[] {
  const rows = getDb()
    .prepare(
      `SELECT id, wallet, event_id, strategy_rank, steps_json, tx_hashes_json, status, executed_at
         FROM execution_history WHERE wallet = ? ORDER BY executed_at DESC`
    )
    .all(wallet.toLowerCase()) as {
    id: number;
    wallet: string;
    event_id: string;
    strategy_rank: number;
    steps_json: string;
    tx_hashes_json: string;
    status: string;
    executed_at: number;
  }[];
  return rows.map((r) => ({
    id: r.id,
    wallet: r.wallet,
    eventId: r.event_id,
    rank: r.strategy_rank,
    steps: JSON.parse(r.steps_json),
    txHashes: JSON.parse(r.tx_hashes_json) as string[],
    status: r.status,
    executedAt: r.executed_at,
  }));
}
