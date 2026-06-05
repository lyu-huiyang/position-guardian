/** Tiny assertion helper shared by the script-based checks (pnpm *:test). */
import { logger } from '@/lib/logger';

export function makeChecker(scope: string) {
  let failed = 0;
  function check(name: string, cond: boolean, detail = ''): void {
    if (cond) logger.info(scope, `✓ ${name}`);
    else {
      failed += 1;
      logger.error(scope, `✗ ${name}${detail ? ` — ${detail}` : ''}`);
    }
  }
  return { check, failedCount: (): number => failed };
}
