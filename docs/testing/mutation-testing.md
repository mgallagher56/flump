# Mutation testing

Mutation testing makes one small fault at a time in the code (a `>` becomes `>=`, a `-` becomes `+`) and runs the tests. If no test fails, the fault "survived": the tests would not notice that mistake. The tool is [StrykerJS](https://stryker-mutator.io/). The plan is [E41](https://github.com/mgallagher56/flump/blob/f0642cd/docs/audit/plans/E41-mutation-testing-and-test-speed-plan.md).

Status: a local check, not a CI job. Owner decision, 20 November 2026: "mutation testing takes a long time, so we shouldn't be running it in a pipeline. It should just be a local check we do irregularly, maybe once per month, to verify our tests are in a good state". Eleven packages have a Stryker config and a floor: `packages/finance-engine` (M1 and M2); from M3, `packages/mcp`, `api-contract`, `banking`, `observability`, `format`, `api-client` and `business-details`; from M4, `apps/backend` (guards, interceptors, auth, `security/`, `contract/` and the services; unit and database specs since 24 December 2026, see [the backend's two passes](#the-backends-two-passes)); and from M5, `apps/web` (utils, hooks, services, state, containers and `server/`, the `unit` Vitest project only) and `packages/ui` (helpers and component logic). String faults are off in those last two (decision 7). Faults left over after the kill tests are in the [triage ledger](./mutation-triage.md). No workflow runs it, no job reminds anyone, and nothing checks how old a result is.

## The monthly check

Run it about once a month, or before a release, when someone chooses to. From the repository root:

```bash
bun run mutation all
```

```bash
bun run mutation packages/mcp
```

`bun run mutation <package>` takes a package folder (`packages/finance-engine`, `apps/backend` and so on); `all` runs every package with a `stryker.config.json`, one after another. For each package it builds the package's workspace dependencies from unmutated source, runs Stryker on the whole package with `--force`, then checks the score against the package's floor in [`scripts/mutation-baseline.json`](../../scripts/mutation-baseline.json). It ends with a table of pass or fail per package and exits 1 if any package is under its floor or its run failed.

How long each package took on the laptop (8 cores; the machine was often busy with other work, so times vary by up to three times):

| Package                                                 | Laptop time for a full run |
| ------------------------------------------------------- | -------------------------: |
| `packages/finance-engine`                               |              56 to 106 min |
| `apps/web`                                              |               about 85 min |
| `packages/ui`                                           |               about 55 min |
| `apps/backend` (two passes, needs Docker)               |                 2 h 19 min |
| `packages/mcp`                                          |               about 25 min |
| `packages/api-contract`                                 |                about 3 min |
| `packages/api-client`                                   |                about 2 min |
| `packages/format`                                       |                about 1 min |
| `packages/banking`, `observability`, `business-details` |           under 1 min each |

`all` takes about six to seven hours. Run one package at a time if that suits better.

While a package runs:

- Stryker writes the faults into the real source files (`inPlace`) and adds `// @ts-nocheck` to them, then puts the originals back from `.stryker-tmp/` when it ends. Do not edit or commit files in that package until it finishes; a commit hook that stashes changes would put the real source back mid-run.
- To stop a run, press Ctrl+C. It puts the files back. It can leave `stryker-setup-*.js` files in the package folder, which are git-ignored and safe to delete.
- Reports land in `<package>/reports/mutation/` (`mutation.html` to open in a browser, `mutation.json`), git-ignored.

Other commands:

- One file while writing tests: `cd packages/mcp && node ../../node_modules/@stryker-mutator/core/bin/stryker.js run --mutate "src/auth/scopes.ts"` (a line range works too: `"src/x.ts:20-44"`). This reuses earlier results from `reports/mutation/stryker-incremental.json`; add `--force` to rerun everything. A module-level fault can keep a stale result in incremental mode, so confirm with `--force`.
- Check a report again, or list what survived: `bun run mutation:score check apps/backend` and `bun run mutation:score survivors apps/backend` (each takes an optional report path).
- The backend's Stryker config runs [`vitest.stryker.config.ts`](../../apps/backend/vitest.stryker.config.ts), the `unit` project of `vitest.config.ts` alone, with no database. That is the first pass only.
- The web app's Stryker config runs [`vitest.stryker.config.mts`](../../apps/web/vitest.stryker.config.mts), the `unit` project of `vite.config.mts` alone. The `storybook` project runs in a browser, which Stryker cannot mutation-test.

## The backend's two passes

Owner decision, 24 December 2026: "Yes, count both kinds", to the question "Count the database tests in the backend's regular fault check from now on?". It replaces decision 11 ("Keep unit only").

`bun run mutation apps/backend` runs the unit specs on every fault, then the database specs on the places where a fault was missed, and joins the two reports. A fault counts as caught when either pass catches it. A fault that ends the second pass in an error keeps its unit result. Docker must be running.

- The second pass uses [`vitest.stryker-db.config.ts`](../../apps/backend/vitest.stryker-db.config.ts), the `db` project without the migrations specs, against a Postgres container of its own. The container keeps its data in memory and is removed at the end, after Ctrl+C too.
- `reports/mutation/mutation.json` holds the joined result, and `mutation:score` reads it. `mutation-unit.json` and `mutation-db.json` hold each pass. `mutation.html` shows the unit pass only.
- The command lists faults that ended in an error, and faults caught only by a failed lock or a time limit, which may not be real catches. Look at both lists before you raise the floor.
- Stryker runs only the tests that reach a fault, so a database test must not need rows that an earlier test left: it would fail whatever the fault does, and count as a catch.
- Code that runs once when a file loads is not tried in the second pass, so its faults keep the unit result.

The first full measurement, on 24 December 2026 (commit `011165389`):

| Pass                | Faults | Killed / timed out / survived / no coverage | Without timeouts |
| ------------------- | -----: | ------------------------------------------- | ---------------: |
| Unit specs          | 12,735 | 8,239 / 8 / 1,551 / 2,937                   |           64.70% |
| With database specs | 12,735 | 11,512 / 11 / 1,106 / 106                   |           90.40% |

The database pass ran on 4,969 faults. Of these, 4 ended in an error and keep their unit result. Eight catches were taken out by hand: they came from tests that leaned on earlier ones or on the clock, and were missed when measured again.

## Recording a result

- After a monthly run, update `measured` (the score without timeouts: killed / (killed + timed out + survived + no coverage), from the counts the check prints; with no timeouts it equals Stryker's score) and `measuredOn` for each package in `scripts/mutation-baseline.json`, and commit it.
- A floor is floor(measured) - 1 (decision 3). It may be raised with no sign-off when the score allows (the check says so). It only moves down with the owner's sign-off (AGENTS.md section 15), listed under "Guard changes" in the PR.
- A package under its floor: find the new survivors (`bun run mutation:score survivors <package>`), then write the missing tests or add ledger rows as in the [triage ledger](./mutation-triage.md). Survivors recorded as equivalent or not worth killing stay in the count; nothing is suppressed.
- A new package: give it a `stryker.config.json` and a floor. `scripts/check-mutation-score.test.ts` checks that every package with a Stryker config has a floor, and that no workflow runs Stryker.

The score is Stryker's own: faults caught (killed or timed out) over faults caught, survived or with no coverage. Compile and runtime errors are left out, as Stryker leaves them out.

The sections below are the measurement history. The CI workflow they mention (weekly runs in shards, a pull request job) ran from M1 to M4 and was removed on 20 November 2026; its figures stay as a record.

## Versions

| Package                               | Version        | Why                                                               |
| ------------------------------------- | -------------- | ----------------------------------------------------------------- |
| `@stryker-mutator/core`               | 10.1.1 (exact) | Latest release, published 23 October 2026. Needs Node 22 or later |
| `@stryker-mutator/vitest-runner`      | 10.1.1 (exact) | Must match core. Peer range `vitest >=2.0.0`                      |
| `@stryker-mutator/typescript-checker` | not added      | Does not work with TypeScript 7.0.2 (see below)                   |

Both are root dev dependencies only.

## What M0 found on `mortgage.ts`

Machine: an 8-core Apple laptop with 16 GB of memory, Node 22.12.0, Bun 1.4.4. Stryker used 7 test runner processes. Other agent sessions were using the same machine at the time.

| Figure                                          | Value                                                                                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Faults generated                                | 519                                                                                                                                  |
| Killed                                          | 281                                                                                                                                  |
| Timed out (counted as caught)                   | 8                                                                                                                                    |
| Survived                                        | 220                                                                                                                                  |
| No coverage (no test runs the line)             | 10                                                                                                                                   |
| Errors                                          | 0                                                                                                                                    |
| Mutation score                                  | 55.68% (56.78% of covered faults)                                                                                                    |
| Tests in the first run                          | 564, from the test files Vitest finds related to `mortgage.ts`                                                                       |
| Tests run per fault, on average                 | 9.2 to 9.3                                                                                                                           |
| Static faults (module-level, every test reruns) | 25, which Stryker estimates take 91% of the test time                                                                                |
| Wall time, full run                             | 22.5 s and 70.2 s in two identical runs (Stryker's own figure: 21 s and 67 s). The difference is load from other work on the machine |
| Wall time, repeat run with nothing changed      | 10.3 s (Stryker's own figure: 8 s), all 519 results reused from the incremental file                                                 |

The two full runs gave the same counts, and the repeat run reported them unchanged.

Survivors by function, with line numbers in `packages/finance-engine/src/mortgage.ts` at `5fffbfa03`. A line with no note has one survivor; "x3" means three survivors on that line; "nc" marks faults with no coverage.

| Where                              | Survived | No coverage | Lines                                                                                                                                                                                                                      |
| ---------------------------------- | -------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `repaymentPerMonth` (not exported) | 8        | 0           | 21 (x8)                                                                                                                                                                                                                    |
| `projectAmortisedBalance`          | 2        | 0           | 74 (x2)                                                                                                                                                                                                                    |
| `calculateLtvMilestones`           | 23       | 0           | 92 (x3), 95, 97, 98 (x5), 104 (x2), 107 (x8), 108 (x3)                                                                                                                                                                     |
| `calculateMortgageAmortization`    | 44       | 0           | 133, 136 (x2), 144 (x2), 148 (x2), 157 (x5), 160, 162 (x4), 167 (x3), 169, 172 (x2), 173, 187 (x4), 189, 191, 192 (x2), 196 (x4), 200 (x2), 201 (x2), 209 (x2), 211 (x2)                                                   |
| `calculateMortgageVsIsa`           | 45       | 1           | 228, 229 (x2), 232 (x2), 233, 235 (nc), 240 (x5), 241 (x2), 243, 244 (x2), 251 (x2), 252 (x2), 253, 256, 259, 260, 261, 264, 267, 268 (x2), 269 (x2), 272 (x2), 273 (x2), 276 (x2), 277 (x2), 278, 279, 280 (x2), 281 (x2) |
| `calculateMortgagePayment`         | 4        | 0           | 298, 301 (x3)                                                                                                                                                                                                              |
| `calculateMortgageCostSummary`     | 13       | 0           | 324, 326 (x4), 328 (x3), 329, 333 (x4)                                                                                                                                                                                     |
| `simulateMortgageOverpayment`      | 47       | 4           | 373 (nc), 374 (x11), 376 (x2), 385 (x3), 392 (x2), 393, 395, 397 (x2, plus 1 nc), 398 (nc), 401, 403, 409, 415, 416 (x2), 417, 418, 421, 426, 428, 429, 430, 433 (x2), 434, 440 (x4, plus 1 nc), 444, 445, 446 (x2), 447   |
| `compareMortgageOverpayVsSave`     | 34       | 5           | 498, 501 (x4), 503 (x2), 514 (x4), 515, 516, 517 (x4), 519, 527, 528 (plus 1 nc), 529 (nc), 530 (x2 nc), 532 (x2), 533, 537, 538, 540, 543 (nc), 547, 554 (x2), 555 (x2), 556, 557 (x2)                                    |
| Total                              | 220      | 10          | 115 lines                                                                                                                                                                                                                  |

These are not triaged. Some will be equivalent (the changed code behaves the same for every input), and some may be faults TypeScript would reject, because no type checker runs (see below). Triage and kill tests are M2.

## What M2 part B measured (19 November 2026)

Part B wrote tests for the tax and pay files: `uk-*`, `tax-*`, `section24.ts`, `savings-interest.ts`, `workplace-pension.ts`, `paye-salary-for-tax.ts` and the four tax selectors in `picture/selectors`. The owner approved tests that assert tax figures on 19 November 2026; every new figure is worked by hand with its GOV.UK or legislation source in a comment, and the owner signs the figures off in the part B PR. Part B also settled the three faults part A had left as "Tax gate".

Both runs were forced, on branch `e41-m2-kill-tests-b` after PRs 807, 808 and 810.

| Figure                                           | Laptop, one run                   | CI, 8 shards (run 44609048418)      |
| ------------------------------------------------ | --------------------------------- | ----------------------------------- |
| Faults                                           | 11,940                            | 11,940                              |
| Killed                                           | 11,181                            | 11,103                              |
| Of those, killed only by a test's own time limit | 784                               | 0                                   |
| Timed out                                        | 96                                | 139                                 |
| Survived                                         | 597                               | 632                                 |
| No coverage                                      | 59                                | 59                                  |
| **Stryker's score**                              | **94.50%**                        | **94.21%**                          |
| Score without time-limit kills and timeouts      | **93.04%** (see below)            | 93.04%                              |
| Stryker time                                     | 106 min (laptop under heavy load) | about 20 min for the whole workflow |

- The laptop was so loaded that the two self-timing tests (`uk-tax-year.property.test.ts`, 5,000 ms; `uk-what-if.property.test.ts`, 250 ms) failed first for 784 faults. For each of those, and for each timeout, the honest figure counts the fault as caught only when an earlier run on identical source saw a real assertion fail on it (659 time-limit kills and some timeouts qualify). Everything else counts as not caught: 830 faults, each with a ledger row.
- The floor. `scripts/mutation-baseline.json` sets the engine floor at **92%**: floor(93.04) - 1. CI's figure without timeouts is also 93.04%.
- After the independent review, two assertions that pinned possible bugs were removed (investment fees taken off savings interest before tax; a Plan 1 and Plan 2 repayment put wholly on Plan 1). That leaves two more faults not caught, so the honest figure is 93.03% and the floor stays at 92.
- The ledger's "Timeout" class records faults a test does catch but that Stryker reported as timeouts; its "Tax gate" class now holds only the Scottish personal savings allowance band edge, which awaits a ruling (E25).

## What M5 measured (20 and 21 November 2026)

M5 added `apps/web` and `packages/ui`, local only like every package since 20 November (owner: "Yes, reinstate"). [`apps/web/stryker.config.json`](../../apps/web/stryker.config.json) mutates `app/utils`, `app/hooks`, `app/services`, `app/state`, `app/containers` and `server/` (70 files) and runs the `unit` project alone through [`vitest.stryker.config.mts`](../../apps/web/vitest.stryker.config.mts). [`packages/ui/stryker.config.json`](../../packages/ui/stryker.config.json) mutates `src/` without style files, stories, tests, barrels, `tokens/`, `fonts/`, `testing/` (a test helper) and `foundations/` (Storybook pages that display tokens; one of their tests reads its own source, which Stryker's instrumentation changes) (125 files). Since 23 December 2026 it also leaves out the page templates only Storybook shows and four drawing data files; [the decision](../audit/plans/decisions/2026-12-23-mutation-score-exclusions.md) lists them. String faults are off in both (decision 7): 1,177 left out in web and 1,769 in UI, reported by Stryker as "Ignored".

All runs were forced, on the laptop (8 cores, Node 22.12.0, concurrency 7).

| Run                                   | Faults | Killed / timed out / survived / no coverage / errors | Stryker's score | Without timeouts |                          Time |
| ------------------------------------- | -----: | ---------------------------------------------------- | --------------: | ---------------: | ----------------------------: |
| `apps/web`, before                    |  6,836 | 3,551 / 11 / 1,863 / 234 / 0                         |          62.94% |           62.75% |                        85 min |
| `apps/web`, after (rebased onto main) |  6,836 | 4,897 / 11 / 714 / 35 / 2                            |          86.76% |           86.57% |                        54 min |
| `packages/ui`, before                 |  8,496 | 4,558 / 30 / 2,006 / 124 / 9                         |          68.29% |           67.85% |                        55 min |
| `packages/ui`, after (rebased)        |  8,496 | 5,342 / 196 / 1,154 / 27 / 8                         |          82.42% |           79.51% | 71 min (load from other work) |

- The floors. `scripts/mutation-baseline.json` sets `apps/web` at **85%** (floor(86.57) - 1) and `packages/ui` at **78%** (floor(79.51) - 1), from the figures without timeouts, as for the other packages, measured on branch commits `e1826ac9f` (web) and `e392c74bd` (UI) rebased onto main `e6233a249`. The coordinator signed off both floors on 21 November 2026. On 23 December 2026 the coordinator signed stricter floors from full runs that day, by the same rule: `packages/ui` at **89%** (90.89%, with new tests and the files above left out) and `packages/api-client` at **90%** (91.55%).
- The UI timeouts. 196 faults timed out on the after run, against 30 before: 159 of them are in six components (`SimulatorSplitLayout`, `KpiCard`, `Money`, `SliderField`, `LiveRegion`, `CollapsibleDrawer`) where the before run had almost none. Their new tests do not wait on timers or on the screen (`LiveRegion`'s use fake timers), so the likely cause is faults that make a component render again and again until Stryker's time limit, not slow tests; the triage agents saw these faults killed, not timed out, in single-file runs at concurrency 2, and this run was at concurrency 7 on a busy laptop. Not confirmed one by one. Stryker counts a timeout as caught; the floor does not.
- Triage. Eight areas, each by its own agent in its own worktree, from the before reports: 4,227 faults not caught. New tests kill 2,279; the rest have rows in the [triage ledger](./mutation-triage.md). No survivor showed a bug in source.
- What is mostly left: in UI, faults that only change a Panda style object, a chart's labels and SVG geometry, or Storybook-only page templates; in web, `getSandboxPersonaData` in `demoData.ts`, which has no production caller (171 faults).

Lessons:

- Stryker puts back the copies of every file it took at the start, test files included, when a run ends. A test edited while a run is going in that package is lost.
- `related: true` misses tests that load the module with `await import(...)`: the older `useUserProfile` tests did, so its faults looked untested. The new tests import the hook statically.
- Web tests that read source files as text pass on instrumented code (the text they look for is still there); UI's `TypographyScale` test did not, hence the `foundations/` exclusion.
- `apps/web` is not an ES module package, so its Stryker Vitest config is `.mts` (it awaits the Vite config).

## What M4 measured (20 November 2026)

M4 added `apps/backend`. [`stryker.config.json`](../../apps/backend/stryker.config.json) mutates the guards, interceptors and filters, `src/auth`, `src/security`, `src/contract`, every module service, the beta invite services and `bank-connection-oauth.ts` (49 files after the rebase onto main). It leaves out migrations, entities, scripts, testing helpers, `main.ts`, `instrument.ts` and module wiring. Stryker runs the unit Vitest project only, read from `vitest.config.ts` by [`vitest.stryker.config.ts`](../../apps/backend/vitest.stryker.config.ts), so the split between unit and database specs stays in one place.

All runs were forced, on the laptop (8 cores, Node 22.12.0).

| Run                                   | Faults | Killed / timed out / survived / no coverage / errors | Stryker's score | Without timeouts |                                 Time |
| ------------------------------------- | -----: | ---------------------------------------------------- | --------------: | ---------------: | -----------------------------------: |
| Unit specs, before                    |  6,300 | 3,663 / 4 / 1,480 / 1,151 / 2                        |          58.22% |           58.16% |  19 min (concurrency 6, load 5 to 9) |
| Unit and database specs, before       |  6,300 | 4,627 / 62 / 600 / 262 / 749                         |          84.47% |           83.35% |              161 min (concurrency 4) |
| Unit specs, after (rebased onto main) |  6,638 | 4,935 / 4 / 1,192 / 504 / 3                          |          74.44% |           74.38% | 25 min (concurrency 6, load 5 to 14) |
| Unit specs, after the review fixes    |  6,635 | 4,924 / 4 / 1,203 / 504 / 3                          |          74.27% |           74.21% |               20 min (concurrency 6) |

- The floor. `scripts/mutation-baseline.json` sets `apps/backend` at **73%**: floor(74.38) - 1, measured on the rebased head, and the same in CI; after the independent review's fixes the laptop figure is 74.21%, which keeps the same floor. Fault counts differ after because `client-key.ts` was rewritten (below) and main added the beta invite module and changed 10 of the mutated files during M4. Before the rebase the same tests scored 74.25%.
- The database run (decision 11, for measuring only, not committed): a throwaway Postgres in Docker, with each Stryker worker given its own database through the `STRYKER_MUTATOR_WORKER` variable, so concurrent workers never reset each other's schema. "Errors" there are runs that stopped with an error, which Stryker leaves out of the score.
- Kill tests were written only for faults that **neither** run caught (survived, no coverage or timed out in both): 924 at first, in six areas by six agents, each in its own worktree, which killed 579; then 142 in the 14 files main changed or added during M4, measured again with the database specs after the rebase, of which a seventh agent killed 27. The rest have ledger rows. Unit tests were not written for faults that only the database specs catch: they would repeat those specs.
- After M4, 1,711 faults are not caught by unit specs. 684 of them are killed by a database spec and 659 more stopped the database run with an error or a timeout; both are counted per file in the [triage ledger](./mutation-triage.md). 368 are caught by neither and each has a ledger row (11 of them were caught until the independent review removed tests that copied a list of bank names or pinned an open question).

Decision 11 figures for the owner:

- Code only the database specs reach: before M4, 1,827 of the 2,631 faults the unit specs missed were killed or errored in the database run. After M4, 1,343 of 1,711.
- Cost: the database run took about 8 times as long as the unit run on the laptop (161 against 19 minutes, at lower concurrency because each worker needs its own database). In CI it would also need a Postgres service in each shard.
- Owner decision, 20 November 2026: option A. Asked "Keep mutation testing on the fast unit tests only, as recommended?", the owner answered: "Keep unit only". The recommendation was to keep option A (unit specs only in the weekly run). The faults only the database specs catch are counted per file in the ledger, so a later change in that number shows. If the owner wants them in the score, a monthly database run, not a weekly one, would cost the least.

On CI, workflow run 44771369701 (a forced manual start of `apps/backend` on the rebased head, commit `193958f9e`, before the review fixes) gave the laptop's figures exactly: 6,638 faults, 4,935 killed, 4 timed out, 1,192 survived, 504 no coverage, 74.44% (74.38% without timeouts). Its four shards took 7 min 33 s to 9 min 17 s. A weekly run costs about 40 runner minutes (four shards of up to 10 billed minutes each, plus the pick and score jobs). The changed-files job on this pull request took 2 to 2.5 minutes. With the engine and the M3 packages (about 160 minutes), the weekly total is about 200 runner minutes.

What the triage found, besides missing tests (each fixed on this branch, test first, with a security review):

- The AI connection token list showed a token as active in the millisecond of its expiry, while the MCP verifier already refused it. It now says expired from that instant.
- The bank OAuth state prune left a state at its exact expiry instant, though it is refused from that instant. The prune now removes it.
- The per-IP rate-limit key now puts an IPv6 address in canonical form first, so one address gives one key however it is written, and a value that is not an address shares one fixed key.

Lessons:

- Agent worktrees made by the Agent tool start from `main`, not from the parent branch: each triage agent had to reset to the slice's commit first.
- `src/observability/scrubbing-console-logger.spec.ts` ("keeps stack frames readable") failed in every agent worktree and passes in the main one: the scrubber redacts stack frames whose path has a hex-like folder name, as the agent worktree names do.
- Faults in SQL text (keyset `ORDER BY` columns, casts, `WHERE` strings) are left to the database specs; a unit fake that matched on the SQL would only restate it. Where a filter is a tenancy contract (`where: { userId }`), the unit tests do assert it.

## What M3 measured (19 and 20 November 2026)

M3 added seven packages: `packages/mcp`, `api-contract`, `banking`, `observability`, `format`, `api-client` and `business-details`. Each has its own `stryker.config.json` like the engine's (Vitest runner, `inPlace`, the explicit `plugins` list, no type checker). What each mutates:

- Every `src/**/*.ts` file except tests and type declarations.
- Barrels that only re-export are left out by name. Files named `index.ts` that hold logic stay in: `banking/src/client/index.ts`, `business-details/src/index.ts` and the `mcp` tool lists.
- `mcp` also leaves out `src/testing/**` (test helpers) and `src/evals/**` (the AI evaluation harness and its persona data, used only by tests).
- `format` leaves out `src/fixtures.ts`, the cross-platform formatter snapshot data.
- `finance-engine` leaves out `src/imports/fixtures.ts` (Marc, 23 December 2026): example data for tests and stories, which no app code imports. It goes back into the score if app code ever imports it, and the floor stays at 92 (`docs/audit/plans/decisions/2026-12-23-mutation-score-exclusions.md`). On that day's forced run it held 360 of the 2,617 faults that survived or had no coverage; without timeouts the score is 93.11% without the file and 92.16% with it.

Two things were new for these packages:

- `api-client` and `mcp` import other workspace packages through their built `dist`, so the first `api-client` run stopped with `Failed to resolve entry for package "@flump/api-contract"`. The workflow now builds each package's dependencies (`turbo run build --filter="{./<package>}^..."`) from unmutated source before Stryker runs. The form with braces matters: `./packages/mcp^...` also built `mcp` itself.
- One-shard packages: `download-artifact` unpacks a single matched artifact with no folder of its own, so the first CI run failed every one-shard score job with "No report from shard 1". The score step now looks for `shard-reports/mutation.json` in that case.

Before and after the kill tests, on the laptop (the 8-core Apple laptop of M0, Node 22.12.0, 7 test runner processes). "Honest" counts timeouts as not caught, and no kill came from a test's own time limit. Errors (the module fails to load) are left out of the score, as Stryker leaves them out.

| Package            | Faults | Score before | After: killed / timed out / survived / no coverage / errors | Score after | Honest after | Floor | Laptop time after |
| ------------------ | -----: | -----------: | ----------------------------------------------------------- | ----------: | -----------: | ----: | ----------------: |
| `mcp`              |  4,212 |       71.12% | 3,893 / 91 / 188 / 34 / 6                                   |      94.72% |       92.56% |    91 |       24 min 45 s |
| `api-contract`     |  1,255 |       86.37% | 1,166 / 0 / 65 / 6 / 18                                     |      94.26% |       94.26% |    93 |        3 min 17 s |
| `banking`          |  1,203 |       69.24% | 1,129 / 8 / 60 / 6 / 0                                      |      94.51% |       93.85% |    92 |              29 s |
| `observability`    |    877 |       88.01% | 841 / 3 / 30 / 3 / 0                                        |      96.24% |       95.90% |    94 |              29 s |
| `api-client`       |    496 |       80.44% | 451 / 1 / 39 / 5 / 0                                        |      91.13% |       90.93% |    89 |       about 2 min |
| `format`           |    402 |       83.33% | 374 / 0 / 28 / 0 / 0                                        |      93.03% |       93.03% |    92 |       about 1 min |
| `business-details` |     67 |       85.07% | 65 / 0 / 2 / 0 / 0                                          |      97.01% |       97.01% |    96 |        about 20 s |

- Each floor is floor(honest after) - 1 (decision 3). `banking` is lower than its tests first gave (94.43%): the review removed assertions that pinned what the CSV reader does with malformed dates, which is not documented, and those 7 faults are now in the ledger.
- Fault counts before were a little different for `api-contract` (1,243), `mcp` (4,175) and `observability` (851): main changed their source between the runs (PR 818 and other merges).
- The first `api-contract` run is skewed low. A git hook briefly put the original source back in the middle of it (see below), and the forced rerun killed many of its survivors with the tests already there.
- First-run times were taken with the machine's load average between 50 and 190 from other sessions: `mcp` took 75 minutes and `api-contract` 13.5 minutes. The final runs had a load of 9 to 20.
- `mcp`'s 91 timeouts are mostly load (the last forced run of two files after review fixes killed 23 that had timed out before). CI, on the same tests one commit earlier, timed out 53 and killed 3,920. Most were killed in the earlier per-file runs; the ledger lists those as "Timed out under load".

On CI, workflow run 44642006734 (a forced manual start of all packages on this branch, at commit `d937a3116`, before the last few tests), each shard took: `mcp` 6 min 33 s to 9 min 0 s across 4 shards, `api-contract` 6 min 5 s, `banking` 1 min 44 s, `observability` 2 min 1 s, `api-client` 1 min 56 s, `format` 54 s, `business-details` 30 s. Its scores were the laptop's at that commit, apart from timeouts: `mcp` 94.51% (3,920 killed, 53 timed out, 197 survived, 34 no coverage), `api-contract` 94.02%, `banking` 95.10%, `observability` 94.64%, `api-client` 91.13%, `format` 93.03%, `business-details` 97.01%.

Workflow run 44648721156 (a forced manual start of all packages at commit `cd28ba092`, with the final tests but before the review fixes) gave these scores without timeouts: `mcp` 93.24% (3,920 killed, 56 timed out, 194 survived, 34 no coverage), `api-contract` 94.26%, `banking` 94.43%, `observability` 95.90%, `api-client` 90.93%, `format` 93.03%, `business-details` 97.01%. Every floor sits at least 1 point under both the laptop's honest figure and CI's. `banking`'s floor of 92 is from the laptop after the review removed 7 assertions (93.85%), which is lower than CI's figure. The engine's figure in that run (86.86%) predates M2 part B, so it says nothing about the engine's floor of 92.

Weekly cost in runner minutes, from that run's jobs (each job rounded up to the whole minute, as GitHub bills it, plus one "pick packages" job per package, since each package has its own cron): `finance-engine` about 91 (8 shards, 85 minutes of shard time), `mcp` about 39 (4 shards, 35 minutes), `api-contract` about 11, and `banking`, `observability`, `api-client`, `format` and `business-details` 3 or 4 each. That is about 160 runner minutes a week in all, about 70 of them for the seven M3 packages. Pull requests that change mutated source add the changed-files job on top.

What the triage found, besides missing tests:

- `observability`: Sentry event scrubbing cut a URL to 2,048 characters before it removed userinfo. Fixed in PR 818, with the same class of problem elsewhere in the package.
- `banking`: a CSV credit card's amount owed was not rounded to pence. Fixed in PR 818.
- `mcp`: an AI connection token was still accepted in the millisecond of its expiry. Fixed on this branch (`token-verifier.ts`, `<=`), with a fake-timer test.
- `format` (`date.ts`) and `api-contract` (`IsoDate` in `primitives.ts`) refuse dates in the years 0000 to 0099, because `Date.UTC` maps them to 1900 to 1999. Recorded as Possible bug in the ledger and not fixed.
- `banking/src/client/index.ts`: the doc comment says fewer than 7 days is "expiring soon", while the code uses 7 days or fewer. Recorded as Possible bug.

Lessons for later slices:

- Never commit while an in-place run is going. The commit hook (lint-staged) stashes unstaged changes and restores them, so for a moment the real source is back under the running tests. That is what skewed the first `api-contract` run.
- Two Stryker runs in the same package at once would overwrite each other's faults. For `mcp`, four triage agents each worked in their own git worktree on their own files, and their test commits were cherry-picked onto the branch.
- A run with `--mutate` on a few files keeps the other files' results in the report only through the incremental file. Use `--force` on the whole package for the figures that set a floor.

## What M2 part A measured (19 November 2026)

Tests were written for the engine files outside tax and pay: 46 files, from `health-score.ts` (35% before) to the `picture` selectors. Every expected figure is worked by hand in a comment beside it (AGENTS.md section 14). Faults that no honest test can catch are in the [triage ledger](./mutation-triage.md) with a reason. The property tests in `retirement.test.ts` and `uk-tax.property.test.ts` now have a fixed seed, so their results repeat.

Both runs were forced (no saved results), on branch `e41-m2-kill-tests-a`.

| Figure                                      | Before (M1 laptop) | Laptop, one run | CI, 8 shards (run 44583684783) |
| ------------------------------------------- | ------------------ | --------------- | ------------------------------ |
| Faults                                      | 11,863             | 11,918          | 11,916                         |
| Killed                                      | 8,208              | 10,338          | 10,305                         |
| Timed out (counted as caught)               | 66                 | 52              | 265                            |
| Survived                                    | 3,092              | 1,342           | 1,162                          |
| No coverage                                 | 470                | 167             | 167                            |
| **Stryker's score**                         | **69.91%**         | **87.32%**      | **88.83%**                     |
| Score without time-limit kills and timeouts | not measured       | **86.07%**      | 86.60%                         |
| Stryker time                                | 66 min             | 65 min          | 20 min for the whole workflow  |

- 97 faults on the laptop were "killed" only by a test's own time limit: the 5,000 ms sweep in `uk-tax-year.property.test.ts` and the 250 ms curve in `uk-what-if.property.test.ts` failed for being slow, not for a wrong figure. All are in tax files (80 in `uk-tax-thresholds.ts`). CI had none. They are not counted as caught.
- CI timed out 265 faults against 52 on the laptop; 109 of CI's are in `tax-rules.ts`, where the laptop shows the same faults as survivors. Part B triages them.
- The floor. `scripts/mutation-baseline.json` sets the engine's floor at **85%**: floor(86.07) - 1, from the laptop score with time-limit kills and timeouts left out. It is the lowest honest figure, so a later run that times out fewer faults does not fail with no code change.
- After part A, 1,461 faults are not caught on the laptop (survived or no coverage), counting re-measures of `profile.ts` and `psa-band.ts` after PR 808, of `tax-calculator.ts` and `section24.ts` after the Section 24 fix, of `debt-payoff.ts` after the review fixes, and of the two housing selectors after their last tests. With them the score without time-limit kills and timeouts is 86.10%, so the floor of 85 holds. 435 of those faults are in the files part A covered, and each has a row in the ledger (264 rows, as one row may cover several faults on a line). The other 1,026 are in the tax and pay files, for part B.

## What M1 measured on the whole engine

### On `main` after audit slices 4 to 6 (the floor comes from these)

PRs 791, 797 and 798 changed 17 engine files after the first measurement, so the engine was measured again on this branch rebased onto them (commit `49a9e7fa8`). Both runs started with no saved results.

| Figure                        | CI, 8 shards (run 44558249413, attempt 2) | Laptop, one run                                     |
| ----------------------------- | ----------------------------------------- | --------------------------------------------------- |
| Faults                        | 11,863 in 69 files                        | 11,863 in 69 files                                  |
| Static (module-level) faults  | not read                                  | 4,743 (40%)                                         |
| Killed                        | 8,125                                     | 8,208                                               |
| Timed out (counted as caught) | 235                                       | 66                                                  |
| Survived                      | 3,006                                     | 3,092                                               |
| No coverage                   | 470                                       | 470                                                 |
| Errors                        | 27                                        | 27                                                  |
| **Mutation score**            | **70.63%**                                | **69.91%**                                          |
| Score of covered faults       | 73.55%                                    | 72.80%                                              |
| Stryker time                  | 2 min 36 s to 19 min 13 s per shard       | 65 min 39 s (load average 12 to 34 from other work) |
| Whole workflow run            | 20 minutes                                | not applicable                                      |

Of the 11,863 faults, 188 had a different result in the two runs:

- 173 are timeouts.
- 14 were killed on the laptop and survived on CI. 13 of them were "killed" by a test's own time limit failing on the loaded laptop (in `uk-what-if.ts` 7, `uk-tax-thresholds.ts` 4, `uk-take-home.ts` 1 and `uk-hicbc.ts` 1). The other one, in `retirement.ts`, was killed by the unseeded property test in `retirement.test.ts` ("Property failed after 16 tests"), which M0 flagged.
- 1 was killed on CI only: the same fake-timer case in `uk-tax-year.ts` as in the first measurement.

The floor. `scripts/mutation-baseline.json` sets the engine's floor at **68%**: floor(69.91) - 1, from the lower of the two runs. A floor from the CI run (69%) could fail a later run that happened to time out fewer faults, with no code change.

Files with the most faults no test caught on CI (survived plus no coverage): `retirement.ts` 285, `profile.ts` 284, `debt-payoff.ts` 264, `mortgage.ts` 230, `tax-calculator.ts` 218, `health-score.ts` 216 (score 35.33%), `portfolio.ts` 156. The weekly job summary lists the top 15.

### First measurement, before the rebase

Two full runs of the same engine source and config (branch commit `c82c6b53d`): one on CI in eight shards, one unsharded on the laptop.

| Figure                              | CI, 8 shards (run 44544787241)                                 | Laptop, one run                                                                                   |
| ----------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Machine                             | `ubuntu-latest`, 4 test runner processes per shard, Node 24.22 | 8-core Apple laptop, 7 test runner processes, Node 22.12.0, load average 24 to 33 from other work |
| Files instrumented                  | 69 (68 with faults)                                            | 69 (68 with faults)                                                                               |
| Faults                              | 11,577                                                         | 11,577                                                                                            |
| Static (module-level) faults        | 21% to 53% per shard                                           | 4,483 (39%), estimated at 99% of the test time                                                    |
| Killed                              | 7,905                                                          | 7,912                                                                                             |
| Timed out (counted as caught)       | 181                                                            | 42                                                                                                |
| Survived                            | 2,992                                                          | 3,124                                                                                             |
| No coverage                         | 472                                                            | 472                                                                                               |
| Errors                              | 27                                                             | 27                                                                                                |
| **Mutation score**                  | **70.01%**                                                     | **68.87%**                                                                                        |
| Score of covered faults             | 72.99%                                                         | 71.80%                                                                                            |
| Stryker time                        | 3 min 37 s to 18 min 13 s per shard, about 72 minutes in all   | 55 min 37 s                                                                                       |
| Whole workflow run, start to finish | 19 minutes                                                     | not applicable                                                                                    |
| Incremental file                    | 210 to 292 KB per shard in the Actions cache (compressed)      | 17.4 MB for the whole package                                                                     |
| HTML and JSON report                | 3.0 to 5.0 MB per shard artifact                               | 8.6 MB and 8.4 MB                                                                                 |

`mortgage.ts` alone scored 55.68% in both runs, the same as in M0.

A second CI run (44554616807) on a commit that added one comment line to `check-in-day.ts` restored each shard's incremental file. Each shard took 30 to 56 seconds, and the whole run under 2 minutes. That run is the one that found shards carrying over moved files (previous section). Scored again with the fix, its eight reports give the same 11,577 faults and 70.01%.

The pull request job, on the same commit, mutated only `check-in-day.ts`: 86 faults, 10 seconds of Stryker time, 36 seconds for the job.

How the two runs differ. Comparing every fault by file, position, fault type and replacement, 147 of the 11,577 faults had a different result:

- 139 are timeouts. 138 faults survived on the laptop and timed out on CI, and one was killed on the laptop and timed out on CI. Stryker sets each fault's time limit from the first test run, so a timeout depends on the machine. Timeouts count as caught, which is most of why CI scores higher.
- 7 were killed on the laptop and survived on CI (4 in `uk-rule-sources.ts`, 3 in `uk-tax.ts`). Every one was "killed" by a test that times itself: `uk-tax-year.property.test.ts` expects a sweep to finish in under 5,000 ms, and `uk-what-if.property.test.ts` expects a curve in under 250 ms. On the overloaded laptop these took 5,017 to 6,405 ms and 252 to 335 ms, so the test failed for being slow, not for a wrong figure. M2 should treat these as not caught.
- 1 was killed on CI and survived on the laptop: a static fault in `uk-tax-year.ts` line 116, caught on CI by the fake-timer test for the 5/6 April rollover. Not explained.

Sharding did not change which tests caught which faults: no fault moved between killed and survived for any other reason.

The plan estimated 30 to 90 minutes for the engine's full run. The two unsharded runs took 56 and 66 minutes, inside that range. Sharded on CI it takes about 20 minutes of wall time.

## Answers to the M0 questions

**Does the Vitest runner work on Vitest 5.1.0 and TypeScript 7.0.2?** Yes. The first test run and every fault run completed with Vitest 5.1.0, with no errors. Vitest strips types without checking them, so TypeScript 7 does not get in the way of the runner.

**What Node version is needed, and what does CI have?** Stryker 10.1.1 declares `node >=22.0.0`. Locally it ran on Node 22.12.0. CI jobs run on the `ubuntu-26.04` image (from the "Set up job" log of CI run 44527588500 on `main`). No workflow has a `setup-node` step, so jobs use the image's Node. Jobs in that run used four builds of the image. The readme for one of them (`ubuntu26/20261111.196` in `actions/runner-images`) lists Node.js 24.22.2, which meets Stryker's need. The image can change under us, so M1 should still pin Node with `actions/setup-node`.

**Does the sandbox copy work in this Bun workspace, or is `inPlace` needed?** `inPlace` is needed today. Two separate problems:

1. Plugins. Stryker finds plugins by listing the folder next to its own package. Bun installs packages into an isolated store (`node_modules/.bun/...`), where the runner is not a neighbour, so Stryker warned `Unknown stryker config option "vitest"`: it had not found the runner plugin. Fix, now in the config: list the plugin by name in `plugins`. Node then resolves it from the root `node_modules`.
2. The sandbox. By default Stryker copies the package into `.stryker-tmp/sandbox-*` and rewrites relative paths in `tsconfig.json` so they still work from the copy. That rewrite loads the `typescript` package's programming interface, which TypeScript 7 does not have. The run stopped with `TypeError: ts.parseConfigFileTextToJson is not a function`. With the rewrite skipped (by pointing `tsconfigFile` at a missing file, as a test only), every test file then failed with `Failed to load tsconfig '../../packages/typescript-config/base.json': Tsconfig not found`, because the engine's `tsconfig.json` extends a relative path that is wrong from inside the copy. `inPlace` skips both the copy and the rewrite.

A likely way back to the sandbox, not tried: make the engine's `tsconfig.json` extend `@repo/typescript-config/base.json` by package name, so the path works from the copy, and stop Stryker loading the TypeScript interface. That touches a shared config, so it is left to M1. Panda's `styled-system` and web's imports from `../../scripts` were not tested: M0 touched only the engine.

**Can the runner target a single Vitest project?** Not by an option. The runner's options are `configFile`, `dir`, `related` and `pool`. It passes `configFile` to Vitest and then runs every project that config defines (`vitest-test-runner.js`, the `init()` and `run()` methods). So web's M5 run needs its own small config file that defines only the `unit` project, passed as `vitest.configFile`. This is read from the runner's source, not run against web.

**Does the TypeScript checker work?** No. With `@stryker-mutator/typescript-checker` 10.1.1 the run stopped at start-up with `TypeError: Cannot read properties of undefined (reading 'fileExists')`. Its `experimentalNativePreview` option, with TypeScript 7.0.2 installed under the `@typescript/native` alias as its docs say, stopped with `TypeError: Cannot read properties of undefined (reading 'readFile')`. Both come from the plugin calling the TypeScript programming interface, which TypeScript 7 does not have. The plugin and the alias were removed again. Without a checker, a fault that would not compile is still run as a test, so it costs time and may show as a survivor that triage must recognise.

**How do `fast-check` property tests behave under per-test coverage?** As normal tests. A full run on `src/picture/selectors/housing-cost.ts`, whose property tests use a fixed seed, gave the same result twice: 224 faults, 183 killed, 40 survived, 1 no coverage, score 81.70%, in 64 s and 54 s. The status of each fault was identical between the two runs. Two cautions:

- Six engine test files use `fast-check`. Four pass a fixed `seed`. Two do not: `src/retirement.test.ts` and `src/uk-tax.property.test.ts`. A fault in code they reach could be killed in one run and survive the next. M2 should give them a seed before trusting scores for that code. (`src/uk-what-if.property.test.ts` mentions `fast-check` only in a comment and uses its own seeded generator.)
- 148 of the 224 faults in that module (66%) were static (module-level), and Stryker estimated they took 96 to 97% of the test time. The runs averaged 71 to 72 tests per fault. Property tests make static faults expensive. Stryker's `ignoreStatic` option would skip them, but that is a form of ignore list, so it is not used.

**How big is the incremental file?** 811 KB for one module (519 faults, 560 tests in the file). The HTML report was 803 KB and the JSON report 569 KB. A whole-package size is not measured; it grows with faults and tests, so it should be measured in M1 before choosing the Actions cache.

**How can `mutate` be limited to changed files in a pull request?** There is no "since" option, but two things work. `--mutate` on the command line replaces the config's list, and an entry can carry a line range (`file:startLine-endLine`). A test run with `--mutate "src/mortgage.ts:32-44"` instrumented 3 faults instead of 519. So the M1 pull request job can build the list from `git diff --name-only` (source files only, no tests) and, if wanted, line ranges from the diff hunks. With incremental mode on as well, unchanged faults are reused rather than rerun.

## Known limits

- `inPlace` writes into real source files during a run, so a package's files are not edited or committed while it runs.
- No type checking of faults (TypeScript 7).
- Incremental mode can keep a stale result for a module-level (static) fault after a new test is added: in M3 a fault in `api-contract`'s `tax.ts` stayed "Survived" in an incremental run and was killed by the same test under `--force`. Use `--force` (a line range keeps it short) to confirm a new test's kills.
- Browser-mode Vitest (the Storybook project) cannot be mutation-tested; this is Stryker's documented limit and was not retested.
- The `related` option relies on test files importing the source file. For the engine this held: the first run picked 564 related tests. Backend specs that reach code over HTTP may not be found this way (M4).
- Timings are from one laptop under load from other work, so they vary by a factor of three.

## Not verified

- How much CI timeouts vary from run to run on the same code. The two CI full runs were on different code (181 and 235 timeouts).
- Why the fake-timer test caught one fault on CI but not on the laptop.
- Results from the unseeded property tests in `src/retirement.test.ts` and `src/uk-tax.property.test.ts` were not checked for run-to-run change.
- Web's single-project config and the sandbox in web or `packages/ui` were not run.
- The `tsconfig` package-name fix for the sandbox was not tried. `inPlace` stays.
- Whether standard runners are free for this public repository was not checked on the billing page.

## Recommendation for M1 (from M0)

Go, with changes:

1. Keep `inPlace: true` and the explicit `plugins` list in every package's config, or first try the package-name `extends` fix to bring the sandbox back.
2. No TypeScript checker until the plugin supports TypeScript 7. Triage notes say when a survivor would not compile.
3. Pin Node 22 or later with `actions/setup-node` in the mutation workflow.
4. Measure the engine's full run before choosing the weekly schedule. The plan's estimate of 30 to 90 minutes is still an estimate.
5. Seed the property tests in `src/retirement.test.ts` and `src/uk-tax.property.test.ts` (M2) before trusting scores for the code they reach.
6. For web (M5), add a Stryker-only Vitest config with just the `unit` project.

What M1 did with it: kept `inPlace` and the `plugins` list (1); added no type checker (2); pins Node 24 with `actions/setup-node` (3); measured the full run before choosing the schedule, which led to the shards (4). Items 5 and 6 are for M2 and M5. M2 should also treat kills that come only from a test's own time limit (above) as not caught.
