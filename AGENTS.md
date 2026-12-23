# FLUMP ARCHITECTURE, DESIGN SYSTEM & FILE STRUCTURE LAWS

**Before any UI work** (`packages/ui`, `apps/web`, `apps/marketing`) read [`docs/agents/ui-laws.md`](./docs/agents/ui-laws.md). It holds sections 1 to 4 and 10 in full, and they are binding. The lines below are reminders only.

## 1. COLOCATED COMPONENT DIRECTORY LAW (MANDATORY)

Every component lives in its own PascalCase directory with colocated files (implementation, styles, test, and stories where required). Never a flat `.tsx` component file. No `index.ts` barrel in a component directory: import from the file that defines the name (`Button/Button`, `Button/Button.styles`) (owner, 9 December 2026).

**`apps/mobile`**: every component lives in its own PascalCase directory with `ComponentName.tsx`, `ComponentName.styles.ts` (a StyleSheet factory that takes the theme), `ComponentName.test.tsx` and `ComponentName.states.ts` (named prop sets, shown by the dev gallery and used by the tests, in place of a Storybook file). No `index.ts` barrel.

## 2. DESIGN TOKEN & STYLING LAWS

Semantic tokens only: no hex or RGB values and no primitive scale tokens. Tabular numbers and en-GB formatting on all financial data.

## 3. PROGRESSIVE DISCLOSURE & LAYOUT LAWS

Use the layout components (`KpiStrip`, `SimulatorSplitLayout`, `SliderField`, `ScenarioZone`, `CollapsibleDrawer`, the one tabs component, `PageBody`, `HeroFigure`). Saved figures and scenario inputs stay separate. Type and motion come from tokens.

## 4. DEFINITION OF DONE FOR ANY UI CHANGE

Colocated files, stories in light and dark with zero a11y violations, interactive states tested, the section 5 checks passing and every CI check green.

## 5. PRE-FLIGHT LAW (QUICK CHECKS LOCALLY FIRST, CI DECIDES)

Catch what you can locally before CI has to. CI is usually much slower than the same check run locally, so before creating or pushing to a PR, run each check that is much quicker here than waiting for CI and that the machine can take, and fix what it finds. CI stays the judge of ready.

**Default light checks before every push** (a default, not a fixed line: add or drop a check by the same trade):

1. `bun run lint` (`vp check`: zero Oxlint lint and Oxfmt format errors). To fix, `bun run lint:fix` (or `bun scripts/lint-fix.ts <files>`) is the only fix command: it applies the safe fixes the rule table lists, then formats. Never run raw `vp lint --fix` or `vp check --fix`: they apply every rule's fix, and some change behaviour (Vite+ migration, 3 Dec 2026).
2. `bun run check-types` (zero TypeScript errors across all monorepo packages; add `-- --continue` so one failing package does not hide the rest)
3. `bun run check:laws` (design tokens, tabular numbers, react icons, the lucide direction glyphs (G16), style literals, number inputs, judgement colours, orb-only colours, the GSAP and three.js import ban, dependency versions, copy, the unsigned tax vector ratchet, the one tax engine guard, the value map, the functionality map, skill sync commits, London dates, typed currency, em dashes in Markdown, new code comments, fake-tool PATHs in tests, the lint ratchet, raised baselines and duplicate JSON keys)
4. `bun run knip`
5. The build of each app the change reaches, with the checks that run as part of that build (for example the marketing page weight check)
6. The quick tests: the unit tests of each package the change touches and of the packages that consume it (`bunx vitest run <paths>` or `bun run test --filter=<package>`), and `bun run test:scripts` when scripts change

Light checks need no slot. **Resource-heavy runs** (a full e2e stack, Storybook runs, an emulator or simulator, several builds at once) need a slot from the coordinator, and about two sessions run them at once. Run one when it is much quicker than waiting for CI, for example the one new e2e spec that is the change itself.

When a change removes violations, the baselines go stale and CI fails. Regenerate them with `bun scripts/check-design-tokens.ts --write-baseline`, `bun scripts/check-tabular-nums.ts --write-baseline`, `bun scripts/check-react-icons.ts --write-baseline`, `bun scripts/check-style-literals.ts --write-baseline`, `bun scripts/check-copy.ts --write-baseline`, `bun scripts/check-value-map.ts --write-baseline` and `bun scripts/check-lint-ratchet.ts --write-baseline`, then commit the updated baseline files. The number-input, judgement, London date, typed currency and Markdown em dash checks (`scripts/check-input-types.ts`, `scripts/check-judgement-tokens.ts`, `scripts/check-london-dates.ts`, `scripts/check-typed-currency.ts`, `scripts/check-doc-dashes.ts`) fail only when a count rises; a fall prints `IMPROVED` and passes, so regenerating their baselines is optional.

**A branch opened before the Vite+ migration:** after rebasing onto it, run the three scripted steps in this order, then fix what `bun run lint` still reports by hand:

1. `bun run migrate:vite-plus-imports` (Vitest and Vite imports move to `vite-plus`)
2. `bun run format` (Oxfmt)
3. `bun run lint:fix` (the safe fixes only)

**Visual regression runs locally; CI checks the story layer** (owner, 4 December 2026; story check in CI 11 December 2026). Before pushing a change that can move a pixel in `apps/web`, `apps/marketing`, `packages/ui` or a package they render (tokens, icons, illustrations, copy), run `bun run test:visual:docker` (Docker: OrbStack on the Mac, `dockerd` in a cloud session). It shoots the stories tagged `visual` in light and dark and a short list of key pages; `-- --stories` runs only the quick story layer. A new page-level component gets a story tagged `visual`. Where shots differ on purpose, run `bun run test:visual:docker:update`, look at every changed image, and commit them in the same PR. Never commit baselines from anything else. The PR's Tests line gives the result. Detail: `apps/e2e/README.md` "Visual regression".

**Leave to CI:** the slow suites: the full `bun run test` across the monorepo, Storybook a11y (light and dark), the full E2E smoke run and the Docker images. Android e2e is not in CI: run `bun run test:e2e:android` on a local emulator before a change to `apps/mobile` or a package it uses is ready (`apps/mobile/e2e/README.md`). Run one of these locally (in a slot) only when it is quicker than waiting for CI, or to reproduce or debug a CI failure.

**After pushing:** wait for CI on the pushed commit. A PR is ready to merge only when every CI check on its latest commit is green; say so only then. The advisory "Accessibility gate" and "Interaction cost" jobs are the exception: they run once, when the PR opens (and daily on `main`), and do not block a merge, but read a red one and say in the PR what it found. After a later change to the UI, re-run them with `gh workflow run a11y-gate.yml --ref <branch> -f update=false` (or `interaction-cost.yml`). Every push to a PR costs about 45 CI minutes, so push finished work, not each commit. If CI fails, read the failing job (`gh run view <id> --log-failed`), fix it and push again. Never ask for a merge on pending or failing CI, and never merge on the strength of local checks alone.

## 6. SUBAGENT MODEL LAW

When spawning any subagent (Agent/Task tool, workflows, parallel agents, `start_session`, or session forks that accept a model override), agents MUST set the model explicitly and never leave it to inherit from the parent session. Pick by the job (tiers moved up one level on 2026-11-13; simple coding relaxed on 2026-11-19):

- `haiku`: trivial, fully specified work only (one known file or command, no judgement, a wrong answer obvious at a glance). If unsure between `haiku` and `sonnet`, use `sonnet`.
- `sonnet`: simple tasks and lookups; mechanical implementation with an exact spec (renames, applying review findings, rebases, snapshot updates); and simple coding that `opus` is overqualified for, such as smaller fixes (known cause, small change following an existing pattern, inside one module, tests plain from the task). Money and tax maths, auth and security, privacy and data handling, and migrations stay on `opus` however small.
- `opus`: code, tests and docs beyond that; all code review (a smaller-fix lane's independent review stays on `opus`); complex investigation; straightforward decisions (a clear best option, low stakes, easily reversed).
- `fable`: plans, specs and complicated decisions (several competing options, high stakes or hard to reverse, legal/financial/security implications, conflicting evidence, as in the owner-decision rounds in `docs/audit/plans/DECISIONS.md`). Plan and decision subagents stay read-only, are given the options and the relevant evidence, and return the document or recommendation; the parent writes any file.

Never use `opus` or `fable` for anything outside the jobs above. When in doubt between two tiers, use the cheaper one, with two exceptions: `haiku` vs `sonnet` (use `sonnet`), and the work named above as staying on `opus` (all code review; money and tax maths, auth and security, privacy and data handling, migrations), which is never downgraded.

A per-spawn `model` always overrides an agent file's pinned default, and every workflow `agent()` call passes `model`. `.claude/hooks/require-model.sh` refuses an Agent, Task or `start_session` call with no model (forks and calls where model does not apply pass). The agent files, their pinned defaults, the three spawns that differ from them and the workflow rules are in [`docs/agents/subagent-models.md`](./docs/agents/subagent-models.md). Owner exception, 17 December 2026: opencode's default coding model is `sonnet`, and Antigravity's is `Gemini 4 Neon`, executing plans that Claude makes and orchestrates; the lanes this section keeps on `opus` (money and tax, auth and security, privacy, migrations) and all review still apply. How to run opencode is in [`docs/agents/opencode.md`](./docs/agents/opencode.md).

## 7. RTK TOKEN-SAVING LAW (RUST TOKEN KILLER)

A hook adds the [`rtk`](https://github.com/rtk-ai/rtk) prefix to supported commands, so there is nothing to do for a command at the start of a line. The hook does nothing after a leading `cd ... &&` or inside pipes, loops, subshells and wrappers: type `rtk` yourself there. Never dump a whole file from another ref with `git show <ref>:<path>`. Detail: [`docs/agents/rtk.md`](./docs/agents/rtk.md).

## 8. CONTEXT AND TOKEN EFFICIENCY LAW

Every token an agent reads is paid for again on each later turn of that session, so keep contexts small.

- **One task per working session.** When a session's or subagent's task is merged, it reports its follow-ups and stops. New work starts in a fresh session or subagent with a short brief, never in a long-running one. The thread that coordinates them (a coordinator session, or the main thread of an agent that hands tasks to subagents) may carry on from task to task; the rule is for the conversations that do the work (owner, 21 November 2026).
- **Fewer, larger PRs.** Bundle related tickets into one PR and do not stack PRs on other open PRs.
- **Lean subagent reports.** Ask subagents for conclusions with file paths and line numbers, with a word limit, not file dumps or full logs. The default limit is 150 words for an implementation report and 250 for a review; a report lists only what must be fixed, what was not verified and what is left. Do not read a subagent's transcript file.
- **Shapes that merge.** A new owner decision is a new file in `docs/audit/plans/decisions/`, never a line in `DECISIONS.md`. Put a new row or list entry where it belongs, not at the end. Never write a running total into a test or a document: name the things instead. A generated file nobody ships is not committed.
- **Short PR descriptions.** A PR description is at most 1000 characters (owner, 22 November 2026). Keep the headings the laws ask for ("Tests", "Guard changes", the reviewer line, review-only rules checked, tests skipped locally) at one or two lines each. Detail belongs in the code, the tests and the plan documents. The "PR description" workflow checks the cap, the Tests, Guard changes and Review lines, undeclared suppressions and em dashes; run it before pushing with `gh pr view <n> --json title,body,author,headRefName | bun scripts/check-pr-body.ts -`.
- **Do not wake a large agent for a small job.** A resumed subagent re-reads its whole conversation. Once its PR is open, the coordinating thread does the rebase, the push and the PR description edit itself, and sends a subagent back only for code changes. A rebase that needs a conflict resolved in code is a code change: it goes back for review.
- **Read narrowly.** Read the part of a file you need (offset and limit), search before reading, and do not re-read a file you just edited.
- **Read logs and output files by range.** Use `rtk read <file>` with a range, or `rtk log`, rather than `tail -c` or `cat` on a whole file.
- **Edit files with the Edit tool.** Do not rewrite files through `python3` or `perl -pi` heredocs: the script and its output both cost tokens, and the Edit tool sends only the changed text.
- **Do not poll.** Wait for the notification from a background command, subagent or session instead of re-checking it. Run long commands in the background.
- **Pick the cheapest model that fits** (section 6), and give mechanical work and simple coding (section 6) to `sonnet`.
- **Keep command output short.** Use `rtk` (section 7), `--json` with a `-q` filter on `gh`, and `| tail` or `| head` on anything long.
- **Coordinating lane sessions.** A session that coordinates others follows [`docs/agents/coordinator.md`](./docs/agents/coordinator.md).

## 9. DEPENDENCY VERSIONS

A dependency declared in more than one workspace `package.json` uses the same version string everywhere; `check:laws` enforces it. Bump every workspace together. An exception needs sign-off first (section 15). Detail: [`docs/agents/laws-detail.md`](./docs/agents/laws-detail.md).

## 10. UX GUIDELINES AND STYLE GUIDE

The documents in `docs/ux/` (UX-GUIDELINES, STYLE-GUIDE, CROSS-PLATFORM) are the standing rules for how Flump behaves and looks. A law or test outranks them, and owner decisions (`docs/audit/plans/decisions/`, and `DECISIONS.md` beside it for those before 23 December 2026) outrank all. A PR that changes a flow the mobile app shares either changes the phone too, or adds a file to `docs/audit/plans/mobile-parity/` saying what the phone still lacks. A PR that touches UI says which review-only rules it checked. Motion has two settings: the apps follow tiers A to C (UX-GUIDELINES 12.1: no count-up on real money, no three.js or GSAP outside `apps/marketing`), the marketing site follows 12.2. Full text: [`docs/agents/ui-laws.md`](./docs/agents/ui-laws.md).

## 11. COPY LAW

Before writing or changing any string a user or a model reads, read [`docs/copy/COPY-GUIDE.md`](./docs/copy/COPY-GUIDE.md).

- Plain en-GB, sentence case, 25 words a sentence at most, no exclamation marks, em dashes or ampersands, one approved word per concept.
- No clipped pairs: never two or three short phrases joined by commas in place of a sentence ("Every account in one clear view, added up into your net worth"). Write a plain sentence with a verb (guide 5.4; guard rule `clipped-pair`).
- Never judge anyone's finances.
- Facts, not recommendations: `docs/compliance/advice-boundary-policy.md` (R1 to R8) and the claims rule outrank everything. Fixed wording is never reworded without the owner.
- Every claim in the copy has its proof in `docs/copy/claims/` (COPY-GUIDE 7.4). If it cannot be proven, change the line.
- `bun scripts/check-copy.ts` (in `check:laws`) is a ratchet; an `ALLOWED_PHRASES` entry needs sign-off first (section 15).

Detail: [`docs/agents/laws-detail.md`](./docs/agents/laws-detail.md).

## 12. INDEPENDENT REVIEW LAW

No pull request merges without a review by a different agent from the one that wrote it: a separate session or a fresh review subagent that wrote none of the change. Owner, 17 December 2026: the reviewer is always a Claude agent, never opencode or Antigravity. This applies to every agent working in the repo, including non-Claude agents. The PR description names who reviewed it and what they could not verify. Release PRs (`chore(main): release`) are merged by the owner and are exempt.

## 13. OPEN DECISIONS LAW

Every plan document carries a status line near the top: `Decisions: open` or `Decisions: accepted on <date>`. A plan with unanswered owner decisions is implemented only in the parts those decisions do not touch. Code must not invent a default for an undecided question.

## 14. HONEST TESTS LAW

- Every new or changed financial calculation has at least one test per behaviour whose expected value is worked out by hand, with the working in a comment.
- A test may not derive its expected value from the function under test.
- A PR report states which tests were skipped locally (for example, those needing a database). "Passes locally" is never claimed for tests that did not run.

## 15. GUARD CHANGES LAW

Changing an allow-list, a numeric limit in a test or law, a scanner suppression, a required check or a security exception needs sign-off before the change is made: from the owner for security exceptions and scanner suppressions, from the coordinator or owner for the rest. The PR description lists every such change under a heading "Guard changes", or says "None". Sample tokens and ids in tests are built at runtime, never suppressed. Lowering a ratchet baseline after removing violations (section 5) needs no sign-off; raising one does, and the commit records it: `Baseline-raise: <file> (signed by <who>): <why>` (`scripts/check-baseline-raises.ts` fails without it). The London date, typed currency, Markdown em dash and layer baselines never rise, signed or not. A new lint, type or scanner suppression is named on the "Guard changes" line by its directive (`oxlint-disable`, `@ts-expect-error`, `nosemgrep`).

## 16. ONE HOME PER VALUE LAW

Before adding, moving or removing a stored value, a browser storage or cookie key, a shared figure or a route, read [`docs/system/README.md`](./docs/system/README.md).

- Every stored fact has one home and one entry in `docs/system/value-map.yaml`. A figure shown in more than one place is computed by one function in `packages/finance-engine/src`; pages, services and AI tools read it from there.
- A PR that adds, moves or removes a column, profile field, storage or cookie key, or shared figure updates the map in the same PR (a new column also goes in its table's `valueMap`, in its feature's `user-data.ts`).
- A PR that adds or removes a route, or changes which facts or figures a section reads, updates the functionality map (route and section level only).
- A PR that changes how a page is used updates its help articles in `packages/copy/src/help/`. `check:laws` names the ones to read ([how](./docs/system/functionality-map/README.md#the-help-articles)).
- The readable views of both maps are made on demand (`bun run value-map`, `bun run functionality-map`) and never committed.
- `check:laws` checks both maps. Raising a baseline falls under section 15.

Detail: [`docs/agents/laws-detail.md`](./docs/agents/laws-detail.md).

## 17. TESTS THAT CATCH FAULTS AND RUN FAST LAW

Before adding or changing any test, read [`docs/testing/writing-tests.md`](./docs/testing/writing-tests.md).

- **A test must fail when the code is wrong.** Assert a specific value, output, state or call; `toBeDefined`, `toBeTruthy`, `not.toThrow` or a snapshot is never the only assertion on a behaviour. Test each comparison on its edge and each branch both ways.
- **See it fail.** Break the code and watch the test fail; a bug-fix test fails before the fix. For logic in `packages/finance-engine`, or in `apps/backend` guards, interceptors, auth or `security/`, run Stryker on the changed files and kill each survivor or give it a row in `docs/testing/mutation-triage.md`.
- **Never weaken a test to make it pass.** Loosening an assertion or deleting a case needs the reason in the PR description. No `.only` or bare `.skip`: lint holds both, and `check:laws` refuses a new test whose only assertions are weak ones.
- **A test must be quick.** In `apps/web`, `packages/ui` and `apps/marketing`, a test file with no DOM starts with `// @vitest-environment node`. No real waiting, network, database or clock in a unit test. A unit test file that takes more than 5 seconds needs the reason in the PR description.
- **Mutation testing stays local.** No workflow runs Stryker.
- **The PR description has a "Tests" heading**: behaviours covered, how each test was seen to fail, anything weakened, skipped or removed.

Detail: [`docs/agents/laws-detail.md`](./docs/agents/laws-detail.md).

## 18. TEST DATABASE CLEAN-UP LAW

Leftover test databases filled the owner's disk once (23 containers and 24 GB of volumes on 25 November 2026), so every container or volume a lane starts for tests is tied to its worktree:

- Label it `--label flump.purpose=test-db --label flump.worktree="$(git rev-parse --show-toplevel)"`, and use `--rm` or an explicit teardown on exit, failure and interrupt. Use anonymous volumes, or create a named one with the same labels (`docker volume create --label ...`), since a container's labels do not reach its volumes.
- Remove it with its volumes before the lane reports ready: `docker rm -fv <name>`, or `bash scripts/ops/clean-test-dbs.sh "$(git rev-parse --show-toplevel)"`.
- When archiving a lane, the coordinator runs `bash scripts/ops/clean-test-dbs.sh <worktree path>`. `--orphans` removes those whose worktree is gone from this machine, so run it on the Mac the worktrees live on; `--dry-run` only lists. No Claude Code hook covers this: `WorktreeRemove` fires only for worktrees made by a `WorktreeCreate` hook.
- Never touch `flump-postgres` (the owner's dev database) or anything not labelled as a Flump test database. The script refuses both.
- The clean-up is for the local OrbStack Docker only: never a remote Docker host, never Railway or any hosted database, never CI. The script refuses unless the `orbstack` context is a socket in `~/.orbstack`, refuses when `CI` or `GITHUB_ACTIONS` is set, and no workflow may call it (`scripts/ci-config.test.ts` checks).

## 19. RULE TABLE

Each rule and what enforces it. "None" means only the reader enforces it: when a mistake under a "None" rule happens again, give it an enforcer in the same change (the `stop-repeats` skill). Drop a row once its mistake cannot happen.

The table is in [`docs/agents/rule-table.md`](./docs/agents/rule-table.md). New rows go in that file, not here. Read it when you add, change or remove a rule or a check, or when a rule's enforcer is in question.

## 20. API CONTRACT COMPATIBILITY LAW

An app installed last month must work against a newer backend, and a newer app against an older one. So within `/v1` a response only gains fields, and a new required field carries a default in `packages/api-contract` (`.default(...)`): the value that is safe and true against an older backend that lacks the field, not merely the new backend's own default. Readers fill it in from an older backend; the server must still send it (the backend's contract check logs a `missing_field`, and the contract suites fail on it). Readers ignore unknown fields. Removing, renaming or retyping a response field needs `/v2` or a signed allow-list entry (section 15). Detail: [`docs/api/versioning.md`](./docs/api/versioning.md).

## 21. LAYER LAW

The repo is kept ready to hold more than one product, so every folder has one of three labels:

- `base`: what any product needs. It imports only base.
- `money`: finance parts any money product could use. It imports money and base.
- `product`: Flump itself. It may import anything.

Base code never names the product, and never assumes pounds, a UK locale, the London clock or HMRC. Money code never names the product. The labels are in `scripts/lib/layer-map.ts`. `bun scripts/check-layers.ts` (in `check:laws`) holds both rules as ratchets, and says when a new folder needs a label. Move code down a layer when a second product needs it or it is plainly plumbing, not before. How to choose: [`docs/agents/layers.md`](./docs/agents/layers.md).

## 22. NO NEW COMMENTS LAW

A branch may not add comments to TypeScript or JavaScript files (owner, 23 December 2026). `bun scripts/check-new-comments.ts` (in `check:laws`) compares the branch with main and fails when the lines of comments go up. It skips `docs/`, skills, `patches/` and generated files. Moving a comment is not a rise, unless its kind is not allowed in the new place. Four kinds are allowed:

- an instruction a tool reads, such as a lint exception with its reason (section 15 still applies);
- the law or GOV.UK page behind a tax figure;
- hand working beside an expected value in a test (section 14);
- one line of `/** */` on something a shared package in `packages/*/src` exports, for a unit or a format.

Put anything else where it can be checked: a clearer name, a type, a test that fails without the code, an error message, a decision file or the commit message. To clear old comments from the files a change touches, use the `clear-comments` skill, not pstack's `no-comments`, which deletes the allowed kinds. Never delete one of the four kinds to make room.

## 23. EFFECTS IN NAMED HOOKS LAW

A page or component does not call `useEffect`, `useLayoutEffect`, `useInsertionEffect` or Expo Router's `useFocusEffect` (owner, 23 December 2026). Work a value out while rendering, act in the event handler that caused it, or load it in a route `loader` or a query. What is left (listening, focus, timers, speaking to a screen reader) goes in a named hook: a `use*.ts` file, or a `.ts` file in a `hooks/` folder or `apps/mobile/src/device`. Look there for one first. A new hook has its own test, and never copies saved data into state: a page derives what it shows from the saved rows.

`flump/no-effect-outside-hooks` in the lint ratchet counts the older ones, and the count only falls. Moving a component's effect into a hook file beside it, unchanged, to pass the check is not a fix.

## 24. FEATURE IMPORTS LAW

A web or phone feature imports another only where the map in `scripts/check-feature-imports.ts` says so (owner, 23 December 2026), and the map never goes in a circle. It reads the imports written in the feature folders, not those a shared folder makes in turn, so what you move to a shared folder must not lead back to the feature you moved it from. When two features need the same thing, move it to a shared folder first (`apps/web/app/components`, `apps/mobile/src/components`, a package); a new line in the map is a design choice, so say why in the pull request. A new feature folder needs its own line, and a line nothing uses comes out.
