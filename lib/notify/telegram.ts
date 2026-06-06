import { logger } from '@/lib/logger';

const API_TIMEOUT_MS = 5000;

/**
 * Send a message to the configured Telegram chat via the Bot API. Best-effort:
 * returns false (never throws) on missing env, timeout, or any error so the
 * demo's core path is never affected (fire-and-forget side channel).
 */
export async function sendTelegram(text: string): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    logger.warn('telegram', 'TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID not set — skipping send');
    return false;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      logger.warn('telegram', `sendMessage HTTP ${res.status}`);
      return false;
    }
    return true;
  } catch (err) {
    logger.warn('telegram', `send failed: ${String(err)}`);
    return false;
  } finally {
    clearTimeout(timer);
  }
}
