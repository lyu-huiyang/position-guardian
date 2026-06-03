<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Git Commit Conventions

Authoritative source for this project's commit rules. `CLAUDE.md` points here.

## Title format

```
type: [Txx ]Summary
```

- **type**: one of `feat` / `fix` / `docs` / `refactor` / `chore` / `test` / `perf` / `deps`
- **Txx** (optional): the TASKS.md task id (e.g. `T1.2`) placed right after the colon
  when the commit maps to a task. Omit it for non-task commits.
- **Summary**: first word Capitalized, English, imperative mood, no trailing period, ≤ 72 chars.

## Body (optional)

- Explain *why*, not *what*. Wrap lines at ~72 chars.
- `deps:` commits MUST state the reason for adding the dependency.

## Hard rules

- **No AI attribution.** Never add `Co-Authored-By`, "Generated with ...", or any
  AI-authorship trailer.
- Commits are **gpg-signed**.
- Commit immediately after finishing a TASKS.md task; update that task's status in the
  same or an adjacent commit.
- Refactors and dependency additions go in their own dedicated commits.

## Examples

```
feat: T1.2 Implement data contract zod schemas
fix: T2.4 Correct Curve remove_liquidity calldata
refactor: T3.1 Extract position card into its own component
deps: Add viem and wagmi
docs: Add confirmed design spec
```

# Local Dev Environment (this machine)

- **Default shell**: fish — `/opt/homebrew/bin/fish` (v4.6.0). Interactive commands the
  user runs are fish, not bash/zsh.
- **Node**: managed by **nvm**, currently **v22.17.1** at
  `/Users/huiyang/.local/share/nvm/v22.17.1/bin` (nvm dir is `~/.local/share/nvm`).
- **npm** 10.9.2 · **pnpm** 10.33.1 (`/opt/homebrew/bin/pnpm`).

## Running node/pnpm from non-interactive tool shells

Agent tool shells do NOT load nvm (no fish profile / lazy-load), so `node` is missing
from `PATH` by default. Prepend the nvm bin dir before any node/pnpm/npm/tsx command:

```bash
export PATH="/Users/huiyang/.local/share/nvm/v22.17.1/bin:$PATH"
```

If the nvm node version changes, update the path above.

