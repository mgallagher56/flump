# opencode: how to use it for coding work

opencode is the second tool, beside Antigravity, that can take coding tasks in this repository. It follows the same rules as every other agent, from one shared source and no copies.

## 1. What it reads

- [`AGENTS.md`](../../AGENTS.md): opencode loads it by itself. It holds the laws.
- [`.agents/rules/working_rules.md`](../../.agents/rules/working_rules.md): loaded through [`opencode.json`](../../opencode.json). Antigravity reads the same file, so a rule changes in one place.
- [`.agents/rules/project_rules.md`](../../.agents/rules/project_rules.md) is not loaded (30 KB paid on every turn). Read the part you need.

Change a rule in `AGENTS.md` or `working_rules.md`, never in a copy.

## 2. Running it

```bash
~/.opencode/bin/opencode run "<short brief>"
```

- Default for coding: `anthropic/claude-sonnet-5-5`, set in `opencode.json` (owner, 17 December 2026). Claude plans and orchestrates; opencode executes the plan. Reviews are not coding: they are done in Claude (a Claude subagent on opus), never in opencode (owner, 17 December 2026). For work `AGENTS.md` section 6 keeps on opus however small, ask the coordinator before using the default.
- Add `-m anthropic/claude-opus-5-5` only for the opus lanes. Otherwise pick the model by `AGENTS.md` section 6, which has the full tiers and the work that stays on opus however small (money and tax, auth and security, privacy, migrations). In short: `claude-opus-5-5` for code, tests, docs and all review, `claude-sonnet-5-5` for mechanical work with an exact spec. Effort stays at medium or below.
- Run it from a worktree on a fresh branch from `origin/main`. Do not use `--auto`; approve what it asks for.
- Briefs are short and name files and line ranges, not contents (section 8).

## 3. What Claude hooks do not cover here

`.claude/hooks` (`require-model`, `token-guard`, `protect-files`, `biome-format`, `component-siblings`) only run in Claude Code. In opencode the agent must follow the same laws by hand: run the pre-flight checks (section 5) before every push, leave the owner-only files and settings alone (`working_rules.md` section 6), format with `bun scripts/lint-fix.ts <files>` (section 5), and use the `rtk` prefix (section 7).

## 4. Spend and secrets

- Check spend with `opencode stats --days 0 --cost`, and per model with `--models`. Report a task that uses far more than similar tasks, and find out why before the next one.
- Never read or print opencode's auth files or any API key. The owner manages keys.

## 5. Review

Code written by opencode is reviewed in Claude, by a Claude subagent on opus that wrote none of the change (section 12). opencode does not review its own or another agent's work.
