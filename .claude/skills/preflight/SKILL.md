---

name: preflight
description: Run the default light checks from AGENTS.md section 5 (lint, check-types, check:laws, knip, the build of each app the change reaches, quick tests) and report real results
disable-model-invocation: true
---

Run these from the repo root, in order. Stop at the first failure, fix it, then restart from step 1.

```bash
bun run lint
bun run check-types -- --continue
bun run check:laws
bun run knip
```

Then:

- Build each app the change reaches, for example `bunx turbo run build --filter=<app>...`, with the checks that run as part of that build (such as the marketing page weight check).
- Run the quick tests: the unit tests of each package the change touches and of the packages that consume it (`bunx vitest run <paths>` or `bun run test --filter=<package>`), and `bun run test:scripts` when scripts change.

This list is the section 5 default, not a fixed line: run a check locally when it is much quicker than waiting for CI and the machine can take it. Light checks need no slot. Resource-heavy runs (a full e2e stack, Storybook runs, an emulator or simulator, several builds at once) need a slot from the coordinator; the slow suites otherwise stay in CI.

If `check:laws` reports stale baselines after a change that removed violations, regenerate them with the `--write-baseline` scripts named in AGENTS.md section 5.

Note: `bun run lint` is check-only (`vp check`: Oxfmt and Oxlint) and never modifies files. If it reports formatting or lint errors, `bun run lint:fix` (`scripts/lint-fix.ts`) applies the safe fixes locally; never raw `vp lint --fix` or `vp check --fix`, which apply unsafe fixes; check `git status` afterwards and mention any auto-fixes.

Report a table of the steps with pass/fail and the actual error output for any failure. Never claim a pass you did not observe. Do not commit, push or open a PR; this skill only verifies. After a push, the PR is ready only when every CI check on its latest commit is green.
