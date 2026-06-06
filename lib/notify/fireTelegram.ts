'use client';

/**
 * Fire-and-forget Telegram notification. Never awaited, never throws to the UI —
 * a failed/slow send must not affect the demo's core path (D-007 spirit). When
 * TELEGRAM_* env is unset the server route just no-ops.
 */
export type TelegramNotifyBody =
  | { kind: 'alert'; eventName: string; severity: string; exposureUsd: number; brief: string }
  | {
      kind: 'confirm';
      strategyName: string;
      rank: number;
      txCount: number;
      firstTxHash: string;
      explorerUrl: string;
    };

export function fireTelegram(body: TelegramNotifyBody): void {
  void fetch('/api/notify/telegram', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => {
    /* fail-silent: side channel must never affect the core flow */
  });
}
