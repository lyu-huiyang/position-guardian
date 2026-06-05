/**
 * Compare the hand-written tool JSON schema in docs/prompts/strategy-planner.md
 * against the zod-derived one (single source of truth). Run: `pnpm tools:diff`.
 * Prints "schemas match" or a list of differing paths (for keeping the doc in sync).
 */
import { readFileSync } from 'node:fs';
import { generateStrategyMatrixEntryTool } from '@/lib/llm/tools';
import { logger } from '@/lib/logger';

const DECORATIVE = new Set(['description', '$schema', 'title', 'additionalProperties']);

function extractHandwrittenInputSchema(): unknown {
  const doc = readFileSync('docs/prompts/strategy-planner.md', 'utf8');
  const anchor = doc.indexOf('完整 JSON Schema');
  if (anchor < 0) throw new Error('anchor "完整 JSON Schema" not found');
  const fence = doc.indexOf('```json', anchor);
  const start = doc.indexOf('\n', fence) + 1;
  const end = doc.indexOf('```', start);
  const parsed = JSON.parse(doc.slice(start, end)) as { input_schema?: unknown };
  if (!parsed.input_schema) throw new Error('handwritten block missing input_schema');
  return parsed.input_schema;
}

function normalize(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(normalize);
  if (v && typeof v === 'object') {
    const src = v as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(src).sort()) {
      if (DECORATIVE.has(k)) continue;
      out[k] = normalize(src[k]);
    }
    return out;
  }
  return v;
}

function deepDiff(a: unknown, b: unknown, path: string, out: string[]): void {
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  const ao = a !== null && typeof a === 'object';
  const bo = b !== null && typeof b === 'object';
  if (!ao || !bo) {
    out.push(`${path || '/'}: handwritten=${JSON.stringify(a)} derived=${JSON.stringify(b)}`);
    return;
  }
  const ar = a as Record<string, unknown>;
  const br = b as Record<string, unknown>;
  for (const k of new Set([...Object.keys(ar), ...Object.keys(br)])) {
    if (!(k in ar)) out.push(`${path}/${k}: missing in handwritten`);
    else if (!(k in br)) out.push(`${path}/${k}: missing in derived`);
    else deepDiff(ar[k], br[k], `${path}/${k}`, out);
  }
}

const handwritten = normalize(extractHandwrittenInputSchema());
const derived = normalize(generateStrategyMatrixEntryTool.input_schema);
const diffs: string[] = [];
deepDiff(handwritten, derived, '', diffs);

if (diffs.length === 0) {
  logger.info('tools-diff', 'schemas match');
} else {
  logger.warn('tools-diff', `${diffs.length} difference(s) (handwritten vs zod-derived):`);
  for (const d of diffs) logger.warn('tools-diff', `  ${d}`);
}
