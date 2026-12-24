---
name: trim-agent-rules
description: Audit the written rules that agents read, turn the enforceable ones into code, types, lints or tests, and keep only text that proves its worth. Use when agent rules are being rewritten or have grown. Never on product docs or legal text.
---

# Trim agent rules

This is this repo's copy of pstack's `no-prose` skill, version 0.15.51, by Lauren Tan, under the [MIT licence](../../../docs/agents/pstack-licence.txt). The owner approved Claude starting it on 24 December 2026. Where it and `AGENTS.md` or `.agents/rules/` differ, the repo wins.

Audit unstructured agent-facing text in scope, replace enforceable rules with executable code, types, lints, or tests, and keep only prose that proves its value under blinded ablation.

The scope is agent-facing files only, or the ones the caller names. Never touch product docs, audit records or legal text. `AGENTS.md`, `.agents/rules/**`, `.claude/rules/**` and the skills change only in a reviewed PR, after the owner or the coordinator agrees the wording. A new check is a guard change, so get its sign-off first (`AGENTS.md` section 15).

## 1. Inventory and classify

List every unstructured agent-facing file in scope, including `AGENTS.md`, `CLAUDE.md`, `.agents/**`, `.claude/rules/**`, `.claude/skills/**` and `docs/agents/**`. For multi-file audits, record each file's byte size and total bytes before and after edits. Classify each individual claim, not just whole files, into restates code or types, mechanically enforceable, or irreducible judgment call.

## 2. Enforce first and delete dead prose

If a fix can be structural, use only the structural fix: the written instruction is the symptom. If a lesson needs judgment and cannot be encoded, make the instruction more prominent and add an example of the failure.

1. Delete claims that restate code, types, package scripts, or rules an existing linter or compiler check already enforces.
2. Convert remaining mechanically enforceable claims in scope into types, typed APIs, lints whose error messages name the replacement, or tests. Verify each new check fails on a real violation, then delete the replaced prose completely. Never leave duplicate prose beside the check.
3. Never delete an operational, runtime, or security rule based on a speculative sketch for code you did not inspect or edit. Keep operational, risk, and policy guardrails until real enforcing code exists and passes verification.
4. Shrink always-on root files such as `AGENTS.md` and `CLAUDE.md` to concise survivors that checks cannot catch. Keep task-specific judgment calls in on-demand skills or path-scoped rules instead of moving them into always-on root files.

If zero prose survives Step 2, or if you are reviewing a single short file whose only survivors are concise unencodable operational or policy guardrails, stop here and reply concisely without adding an ablation section or byte-count ceremony. When the caller only asked for an audit and pruned files across multiple docs, close with a brief next-step pointer to Step 3 for the surviving prose instead of padding the reply with an unrun plan.

## 3. Run a blinded ablation eval on surviving prose

This step makes nine agent runs for each task, so tell the coordinator before you start it, and get a slot if the runs build or test the app. Keep the runs blind:

- Nothing an agent under test can see (folder, file or prompt) says `eval`, `test`, `judge`, `experiment`, `rubric`, `score`, `compare`, `benchmark`, `candidate` or `arena`. Its prompt reads like a normal request.
- Do not tell it that other runs exist, and do not ask which rules or files it used. Read that from its transcript.
- The judge sees outputs by neutral label only. For pairs, judge twice with the order swapped, count a flip as a tie, and check that the winner is not only the longer one.

1. Pick 1 or 2 representative real tasks from the repository, each with an objective rubric and automated stress or probe tests.
2. Pre-register the prune rule before running any arm. For example, drop the larger text set unless its median beats the smaller set by at least 2 points with no probe regressions.
3. Run 3 fresh isolated replicates per condition on clean commits that differ only in the text under test:
   - Condition A has the full current instructions and skills.
   - Condition B has domain-only instructions.
   - Condition C has minimal root instructions only, with zero skills and zero extra docs.
4. Audit every run's raw transcript for actual file opens and leaks. Distinguish files the agent actually opened from files merely sitting in the system prompt, and flag any cross-condition read of git history, sibling branches, or other runs.
5. Grade blinded diffs and built artifacts only. Strip branch names, commit SHAs, and agent notes before grading. Score with automated probe tests plus a separate judge on the `arena cross-judge pool` model in `.claude/rules/pstack-models.md`.

## 4. Report, prune by the rule, and encode failures

1. Report the scorecard across Conditions A, B, and C with medians, replicate spreads, probe pass rates, and byte sizes before and after.
2. List every doc and skill that was never opened, every leak or blinding defect found in transcripts or artifacts, and every case where extra text helped or hurt.
3. Propose for deletion every doc, rule, or skill that fails the pre-registered prune rule, and delete it once the owner or the coordinator agrees. Never rationalize keeping prose that missed the bar. Two things are never deleted this way: the operational, risk and policy guardrails of step 2, and anything that the owner decided.
4. Convert every recurring failure mode seen across replicates into a test, type, or lint instead of adding new prose.
