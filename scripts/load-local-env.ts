/**
 * Side-effect module: force `.env.local` to OVERRIDE any pre-set shell env.
 * Node's `--env-file` does not override already-set vars, and some shells
 * (e.g. Claude Code) pre-set ANTHROPIC_BASE_URL / ANTHROPIC_API_KEY, which
 * would otherwise shadow the gateway config. Import this FIRST in any script
 * that reads env at module load (e.g. the LLM client).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

try {
  const text = readFileSync(resolve(process.cwd(), '.env.local'), 'utf8');
  for (const line of text.split('\n')) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) continue; // skip blanks and full-line comments
    let value = match[2];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    } else {
      value = value.replace(/\s+#.*$/, ''); // strip inline comment for unquoted values
    }
    process.env[match[1]] = value;
  }
} catch {
  // .env.local is optional; ignore if missing.
}
