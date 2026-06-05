/**
 * Minimal logging wrapper. Use this instead of raw `console.*`
 * (see CLAUDE.md anti-patterns). Keeps log lines uniform and lets us
 * silence or redirect output from one place later.
 */

type Level = 'debug' | 'info' | 'warn' | 'error';

const SILENT = process.env.NODE_ENV === 'test';

function emit(level: Level, scope: string, message: string, meta?: unknown): void {
  if (SILENT) return;
  const line = `[${level.toUpperCase()}] ${scope}: ${message}`;
  const args: unknown[] = meta === undefined ? [line] : [line, meta];
  // Single sanctioned place where console is allowed (see CLAUDE.md).
  const sink = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
  sink(...args);
}

export const logger = {
  debug: (scope: string, message: string, meta?: unknown) => emit('debug', scope, message, meta),
  info: (scope: string, message: string, meta?: unknown) => emit('info', scope, message, meta),
  warn: (scope: string, message: string, meta?: unknown) => emit('warn', scope, message, meta),
  error: (scope: string, message: string, meta?: unknown) => emit('error', scope, message, meta),
};
