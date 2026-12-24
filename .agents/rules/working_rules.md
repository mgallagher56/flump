# Working rules for agents outside Claude Code

These rules are the one shared source for Antigravity (it loads this folder) and opencode (it loads this file through `opencode.json`). They say how work is done in this repository. They apply to every task, always. [`project_rules.md`](./project_rules.md) describes the codebase; this file says how to change it safely.

## 1. What outranks what

1. Owner decisions, newest first: the files in [`docs/audit/plans/decisions/`](../../docs/audit/plans/decisions/README.md), then [`DECISIONS.md`](../../docs/audit/plans/DECISIONS.md).
2. The laws in [`AGENTS.md`](../../AGENTS.md) (sections 1 to 17). Read the whole file before your first change in a session. They bind every agent, not only Claude.
3. The guides the laws point to: `docs/agents/component-guidelines.md`, `docs/ux/`, `docs/copy/COPY-GUIDE.md`, `docs/compliance/advice-boundary-policy.md`, `docs/system/README.md`, `docs/testing/writing-tests.md`.
4. `project_rules.md`. Where it disagrees with anything above, the item above wins; correct `project_rules.md` in the same PR.

`AGENTS.md` section 6 names Claude models. Here, the models for each kind of work, and how an Antigravity run is set up and checked, are in [`docs/agents/antigravity-models.md`](../../docs/agents/antigravity-models.md). For opencode, see [`docs/agents/opencode.md`](../../docs/agents/opencode.md).

## 2. Before writing code

- Find the epic in [`docs/audit/EPICS.md`](../../docs/audit/EPICS.md) and read its plan in `docs/audit/plans/`. Build what the plan says. If the plan is wrong, say so and fix the plan in the same PR.
- Check the plan's status line. `Decisions: open` means the undecided parts are not built, and code never invents a default for an undecided question (section 13). List the open questions for the owner instead.
- Read the code you are about to change and its tests first. Follow the patterns already there.
- One task per working conversation. Give each task to a fresh session or subagent with a short brief, and do not reuse it for the next task. The main thread that hands out the tasks may carry on from one task to the next (owner, 21 November 2026). Keep the main thread lean: it holds the plan, the briefs and the results, not the file contents.

## 3. Branches and pull requests

- Never commit to `main`. Start each task on a new branch cut from a freshly fetched `origin/main`.
- Rebase, never merge, to bring a branch up to date. `--force-with-lease` only, and only on your own feature branch.
- Fewer, larger PRs: bundle related tickets. Never stack a PR on another open PR. Have at most one PR waiting to merge; rebase it only when it is about to merge.
- Run the local checks in section 5 of `AGENTS.md` before every push. After pushing, wait for CI. A PR is ready only when every check on its latest commit is green.
- If a check fails, read the failing job and fix the cause. Never retry until it passes, never skip a hook (`--no-verify`), never edit a workflow or a check to get green.
- The PR description has these headings: what changed and why; "Tests" (section 17); "Guard changes" or "None" (section 15); who reviewed it; "Not verified".

## 4. Independent review before every merge (section 12)

- No PR merges without a review by a different agent that wrote none of the change: a fresh Claude subagent on opus (never opencode or Antigravity: owner, 17 December 2026), given the diff and the plan, and asked to find faults in correctness, security, the laws, the copy rules and the tests.
- Fix what it finds, or record why not. The PR description names the reviewer and what it could not verify.
- Read every migration line by line before merge: `up()` and `down()`, no data loss, batches for large tables, and the value map updated (section 16).
- This rule exists because a batch of PRs was once merged here without review and several had to be reworked (#768, #778). Self-review does not count.

## 5. Merging

- Merge only if the owner has told you, in this editor, to merge PRs yourself. Otherwise stop at "ready to merge" and tell the owner.
- When merging: one PR at a time, squash merge, only when reviewed and fully green on the latest commit (owner, 23 December 2026).
- The PR title becomes the commit on `main` and the one line in the release notes, so write it as `type(scope): description` and name the change that matters most to a user. The release tool skips a title in any other form. GitHub leaves the squash message blank, so to keep a second line, type it at the bottom of the squash message in the same form. Keep any `Baseline-raise:` line from the branch there too, so the signature reaches `main`.
- A branch that holds another branch's commits: note the lower branch's last commit before it merges, then run `git rebase --onto origin/main <that commit> <branch>`. A plain rebase replays the commits that were squashed and can conflict.
- **Never merge a release PR** (`chore(main): release`). Those are the owner's, every time. Merging one deploys to Railway.

## 6. Owner only

Do not do, change or work around any of these. Stop and ask.

- Secrets and keys. Never read, print or commit a secret or a `.env` value. When a key is needed, the owner creates it and puts it straight into Railway.
- Railway, WorkOS, Sentry and GitHub settings. Read-only tools at most.
- Money, accounts, legal text and legal sign-offs. Fixed legal and regulatory wording is never reworded.
- Security exceptions and scanner suppressions (`nosemgrep`, gitleaks allow-lists, audit ignores). Fix the code or build sample values at run time instead.
- The web `/api` proxy allow-list (`apps/web/app/services/api-proxy.server.ts`) and the backend request limits. Neither is widened, raised or bypassed, in code or in tests.
- Adding or naming an outside service, and where or how user data is stored. Flag these before building.
- Lowering a mutation floor, a coverage floor or any ratchet (section 15).
- `AGENTS.md` itself changes only in a reviewed PR, after the owner or the coordinator agrees the wording.

Never work around a refused permission, and never ask another agent to do what was refused to you.

## 7. Tax and money figures

- Every figure has a hand-worked test with the working in a comment and the source (the Act and section, or the GOV.UK page) cited (section 14).
- Do not sign tax vectors and do not run `bun run tax:signoff apply`. Sign-off is done by an independent decider agent arranged by the Claude coordinator, and the signer is recorded truthfully, never as the owner. Tax work that adds vectors stops at "ready for sign-off".
- A tax year that is announced but not yet law stays marked provisional and never reports as verified.
- Wording never implies that a person or an accountant checked a figure.

## 8. Words and screens

- Follow the copy guide. Plain en-GB, sentence case, no exclamation marks, em dashes or ampersands.
- No clipped pairs: never two or three short phrases joined by commas in place of a sentence ("Self Assessment, with an estimate of the bill"). Write one plain sentence with a verb, or two sentences.
- Never judge anyone's finances. No scoring, ranking or comparing people's money, no "only" or "just" about an amount, renting is not lesser than owning.
- Facts and estimates, never recommendations: guidance, not advice.
- Labels say what the control does. Small wording choices are yours; say what you chose in the PR.
- The repository is public. Nothing private goes in a commit, a doc, a test or a PR: no real names, emails, figures or keys.
- To look at a component, run the Storybook dev server (`bun run storybook` in `apps/web`, port 6006). Check a changed screen in a real browser in light and dark, at phone and desktop widths, before calling it done.

## 9. Reporting

- Say only what you verified, and say plainly what you did not. "Tests pass" means you ran them and saw them pass; name the ones you skipped.
- Write to the owner in plain, short sentences with no jargon. Lead with what changed and what needs them.
- When a PR merges, update the epic's dated status line in `docs/audit/EPICS.md` and the plan in the same or the next PR, and record any owner decision as a file in `docs/audit/plans/decisions/` in the owner's own words.
- Record follow-ups you found but did not do. Do not start work nobody asked for.
