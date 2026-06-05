import { NextResponse } from 'next/server';
import { getAllEvents } from '@/lib/events/catalog';
import { logger } from '@/lib/logger';

export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  try {
    return NextResponse.json({ ok: true, data: getAllEvents() });
  } catch (err) {
    logger.error('api/events', String(err));
    return NextResponse.json({ ok: false, error: 'failed to load events' }, { status: 500 });
  }
}
