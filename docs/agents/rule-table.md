# Rule table

The full table from section 19 of [`AGENTS.md`](../../AGENTS.md), moved here word for word to keep `AGENTS.md` short. `AGENTS.md` keeps the rule for using it.

| Rule | Enforced by |
| --- | --- |
| Colocated component directories (1) | `packages/ui/src/tokens/architecture.laws.test.ts`, `scripts/check-mobile-laws.test.ts`, `scripts/no-barrels.test.ts`, `.claude/hooks/component-siblings.sh` |
| Semantic tokens, no hex or primitive scale, real spacing steps only (2) | `check:laws`: `check-design-tokens`, `check-style-literals`, `check-judgement-tokens`; `.claude/hooks/token-guard.sh` |
| Tabular numbers on financial figures (2) | `check:laws`: `check-tabular-nums` |
| Layout components and progressive disclosure (3) | Partly: `architecture.laws.test.ts`; the rest None |
| Stories, a11y in light and dark (4) | CI Storybook a11y jobs (required) |
| Local pre-flight, then green CI before "ready" (5) | Required checks (`.github/required-checks.json`, branch protection, owner) |
| `check:laws` passes on today's main, not only on the main a PR was pushed on (5) | The "Repo rules" check: merges the PR into main, runs `check:laws`, and starts again on every open PR when main moves (`.github/workflows/repo-rules.yml`) |
| Visual regression run locally in Docker before pushing a UI change (5) | None (the PR's Tests line) |
| Every spawn sets its model (6) | `.claude/hooks/require-model.sh` (refuses an Agent, Task or `start_session` call with no model) |
| RTK prefix (7) | The global RTK hook |
| PR description: 1000 characters, Tests, Guard changes and Review lines (8, 12, 15, 17) | `scripts/check-pr-body.ts` in the "PR description" workflow (required check) |
| PR title in commit format, as it becomes the squashed commit and the release note | `scripts/check-pr-body.ts` in the "PR description" workflow (required check) |
| One task per session, lean reports, no polling, read narrowly (8) | None |
| No two open PRs add a migration with the same timestamp | `scripts/check-migration-clash.ts` in the "Migration clash" workflow (required check); `migration-files.spec.ts` for main |
| Files most PRs edit keep a shape that merges: decisions as files, lists in order, no committed views (8) | `scripts/merge-shapes.test.ts`; no running totals in tests or documents: None |
| One version per dependency across workspaces (9) | `check:laws`: `check-dependency-versions`, `check-workspace-deps` |
| No new code comments, bar four kinds (22) | `check:laws`: `check-new-comments` (compared with main, no baseline); whether an allowed comment is useful: None |
| No dependency newer than 7 days | `bunfig.toml` `minimumReleaseAge`, Renovate `minimumReleaseAge` (owner, 17 Nov: no lockfile-age CI check) |
| Violet and rose on orb-like elements only (10; STYLE-GUIDE MC1) | `check:laws`: `check-orb-colours` (allow-list in `scripts/lib/orbColours.ts`) |
| No GSAP or three.js outside `apps/marketing` (10; UX-GUIDELINES AT4) | `check:laws`: `check-motion-imports` (imports and `package.json` declarations; no allow-list) |
| Marketing page weights within baseline plus budget, per page (UX-GUIDELINES MK12) | `scripts/check-marketing-weight.ts` in the required Build job (`scripts/marketing-weight-baseline.json`); a baseline or budget raise: `check-baseline-raises` |
| Web app page weights within baseline plus budget, per route (UX-GUIDELINES AT9) | `scripts/check-web-weight.ts` in the required Build job (`scripts/web-weight-baseline.json`); a baseline raise: `check-baseline-raises` |
| Every token and component a web page uses has its styles in the web app's stylesheet | `scripts/check-web-styles.ts` in the required Build job (lists: `apps/web/panda.kept-tokens.ts`, `apps/web/panda.scope.ts`) |
| UX guidelines; parity file for shared flows (10) | Partly: `check-input-types`, the advisory Accessibility gate; the parity file: None |
| Copy rules in app strings (11) | `check:laws`: `check-copy` |
| Every claim in the copy has proof (11) | `check:laws`: `check-copy-claims`; that the proof covers the sentence: None |
| No em dashes in Markdown, agent rules or PR descriptions (11) | `check:laws`: `check-doc-dashes`; `check-pr-body` |
| Facts, not recommendations; fixed wording (11) | Partly: `check-copy` advice rules; the rest None |
| Independent review by another agent (12) | The Review line only (`check-pr-body`); the review itself: None |
| Plan status line `Decisions:` (13) | None |
| Hand-worked expected values; skipped tests stated (14) | None |
| Guard changes signed off before the change (15) | Listing: `check-pr-body`, which also fails when the diff adds a suppression the line does not name (required check); the sign-off: None |
| Ratchet baselines never rise unsigned (5, 15) | `check:laws`: `check-baseline-raises` compares every baseline with main (London date, typed currency, em dash and the two layer baselines: their own checks do, and refuse any raise). A raise elsewhere needs a signed `Baseline-raise:` line in the commit; whether the named person did sign: None |
| One home per value; maps updated (16) | `check:laws`: `check-value-map`, `check-functionality-map`; `user-data-registry.spec.ts` |
| Help articles match the apps and the features map (16) | `check:laws`: `check-help-articles` (links, bold labels, parts changed or added on the branch); that a bold label is on the screen the step names, and that a `Help-checked:` line is true: None |
| One tax engine; signed tax vectors | `check:laws`: `check-one-tax-engine`, `check-tax-signoff` |
| Tests fail when the code is wrong; no `.only` (17) | Oxlint `no-only-tests` and `jest/no-focused-tests` (every test file), `flump/no-bare-skip`, and `flump/no-weak-test` (a test whose only assertions pass for almost any value; ratchet); Stryker locally (`check-mutation-score`); the rest None |
| React effects live in named hooks, not in pages or components (23) | Lint ratchet: `flump/no-effect-outside-hooks`; a hook that only hides the effect: None |
| A feature imports another only where the map says so, never in a circle (24) | `check:laws`: `check-feature-imports` |
| UK dates on the London clock, one London formatter | `check:laws`: `check-london-dates` (ratchet) |
| Amounts in the person's currency; no typed currency in shared copy | `check:laws`: `check-typed-currency` (ratchet) |
| Skills name their sync commit by title, never a hash | `check:laws`: `check-skill-sync-commits` |
| Tests with fake tools use `isolatedPath` (`scripts/lib/fake-bin.ts`) | `check:laws`: `check-fake-bin-path` |
| Entity lists come from `ENTITIES`, never a hand copy | Architecture: the migrations and privacy registry specs derive them |
| Generated files (lockfile, changelogs, styled-system, `.env`) never hand-edited | `.claude/hooks/protect-files.sh` |
| No mock auth literals | `bun run check:auth` in CI |
| The website's phone pictures match the app | `check:laws`: `check-phone-pictures` (a warning: it names the picture whose screen changed since it was taken; it fails only when a file it watches is renamed or removed); that the change can be seen: None |
| Test databases labelled, removed before ready and on archive (18) | `scripts/ops/clean-test-dbs.sh` and `scripts/ops/clean-test-dbs.test.ts` (run by the coordinator when archiving); labelling and removal before ready: None |
| Test database clean-up acts only on local OrbStack, never in CI (18) | `scripts/ops/clean-test-dbs.sh` refusals and `clean-test-dbs.test.ts`; `scripts/ci-config.test.ts` (no workflow, action or package script calls it) |
| Maestro flows take passed values from the runner | None (one instance so far) |
| New API response fields carry a default; no field removed or retyped in v1 (20) | `check:laws`: `check-openapi-breaking` |
| Shared code never depends on the product; every folder labelled base, money or product (21) | `check:laws`: `check-layers` (labels in `scripts/lib/layer-map.ts`, two ratchets); whether a label is the right one: None |
