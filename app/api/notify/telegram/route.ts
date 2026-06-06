import { NextResponse } from 'next/server';
import { z } from 'zod';
import { sendTelegram } from '@/lib/notify/telegram';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';

const AlertSchema = z.object({
  kind: z.literal('alert'),
  eventName: z.string(),
  severity: z.string(),
  exposureUsd: z.number(),
  brief: z.string(),
});
const ConfirmSchema = z.object({
  kind: z.literal('confirm'),
  strategyName: z.string(),
  rank: z.number(),
  txCount: z.number(),
  firstTxHash: z.string(),
  explorerUrl: z.string(),
});
const BodySchema = z.discriminatedUnion('kind', [AlertSchema, ConfirmSchema]);

const SEVERITY_ZH: Record<string, string> = { low: '低', medium: '中', high: '高', critical: '严重' };

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function usd(n: number): string {
  return '$' + Math.round(n).toLocaleString('en-US');
}

function buildMessage(body: z.infer<typeof BodySchema>): string {
  if (body.kind === 'alert') {
    const sev = SEVERITY_ZH[body.severity] ?? body.severity;
    return [
      '🛡 <b>Position Guardian · 风险预警</b>',
      `⚠️ ${esc(body.eventName)}（严重度 ${esc(sev)}）`,
      `受影响敞口 ~${usd(body.exposureUsd)}`,
      esc(body.brief.slice(0, 280)),
      'AI 已生成 3 套避险策略 → 打开 App 查看并一键执行。',
    ].join('\n');
  }
  return [
    '✅ <b>Position Guardian · 已避险</b>',
    `${esc(body.strategyName)}（rank ${body.rank}）`,
    `${body.txCount} 笔交易已上链`,
    `🔗 <a href="${esc(body.explorerUrl)}">在 Explorer 查看交易</a>`,
  ].join('\n');
}

export async function POST(req: Request): Promise<NextResponse> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid JSON body' }, { status: 400 });
  }
  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'invalid payload' }, { status: 400 });
  }
  // Best-effort, non-blocking side channel — always 200 so the client (which
  // ignores the result) is never affected by a send failure.
  const sent = await sendTelegram(buildMessage(parsed.data));
  logger.info('telegram', `${parsed.data.kind} notification sent=${sent}`);
  return NextResponse.json({ ok: true, data: { sent } });
}
