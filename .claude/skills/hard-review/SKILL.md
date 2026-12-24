---
name: hard-review
description: Several reviewers try to break a change or a design, and only findings proven by a run survive. Use on a PR that is large, or high risk in money or tax figures, sign-in, privacy or migrations, before it is marked ready, on a contested design, or when asked for a hard or adversarial review. Use it in place of pstack:interrogate. Not for routine PRs, because it runs three reviewers.
---

# Hard review

Reviewers try to break a change or a design. A finding survives only when a run proves it. Report the findings. Do not apply fixes.

This is this repo's copy of pstack's `interrogate` skill, version 0.15.51, by Lauren Tan, under the [MIT licence](../../../docs/agents/pstack-licence.txt). The owner approved the copy on 24 December 2026, so that Claude can start it. The steps that `interrogate` takes from pstack's other skills are written out here, so it works without the plugin.

## Frame

The scope is what the user names. Otherwise it is the branch diff from its merge base with `main`, through the working tree. Restate in your own words what the change is for and what problem it solves, from the user's message, the commits and the PR description. Ask the user when the intent is unclear.

## Fan out

1. Take one reviewer for each entry on the `interrogate reviewers` line in `.claude/rules/pstack-models.md`. An entry is a `model` and an `effort`: pass both on the `Agent` call. If a model is refused, use the nearest one or drop the seat, keep at least two reviewers, and say so.
2. Give each reviewer its own worktree (`isolation: "worktree"`), and name the commit it checks out. Copy the scope's uncommitted changes into each worktree.
3. Spawn them all in one message as `general-purpose`. None of them may have written the change. Give each one the scope, the intent, the path of its own worktree, and this brief:

> Break this change. Prove each finding with a run against the real code, such as a failing test, a repro script, or command output that shows the wrong behavior. For a design or plan, run a prototype or probe the current tree. Keep repros in your own worktree. Report each finding with a title, the exact command, the output it printed, and the output the intent requires. Leave out anything you did not run. That covers style, naming, structure, and risks that need a future change to matter. No findings is a valid result.

If a reviewer returns nothing, go on without it and say so.

## Verify

Rerun each finding's command yourself, against the real code. A reviewer's own report is not proof. When a rerun disagrees, suspect how you ran it before you suspect the code. Keep a finding when the output shows the failure and the failure breaks the intent. Drop the rest. Merge findings that share a root cause.

Do not pick a best reviewer or vote. Reviewers find different failures, so the verdict keeps every verified finding.

## Output

- **Intent**: the restatement.
- **Findings**: for each verified finding, the command, its output, how it breaks the intent, and the reviewers that found it. Say "no verified findings" when none survive.
- **Dropped**: for each reviewer, the count of dropped findings and why.

Then remove the reviewers' worktrees. This does not replace the independent review of `AGENTS.md` section 12, because it leaves out the repo's laws, the copy rules and anything that was not run.
