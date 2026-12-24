---
name: stop-repeats
description: Make a mistake that agents keep repeating in this repo impossible, by architecture first, then types, then a lint, then a test, with written rules last. Use when the owner or a reviewer corrects the same mistake a second time.
---

# Stop repeats

This is this repo's copy of pstack's `correct` skill, version 0.15.51, by Lauren Tan, under the [MIT licence](../../../docs/agents/pstack-licence.txt). The owner approved Claude starting it on 24 December 2026. Where it and `AGENTS.md` or `.agents/rules/` differ, the repo wins.

The operator keeps correcting agents in this repo for the same mistakes. Change the repo so the next agent can't make them.

Assume every contributor is an agent that sees only the files it opened, copies the nearest example, and takes the shortest path that compiles. Design the repo so a change that looks right from one file is right for the whole repo.

## Find the mistake classes

First, read recent commits, reverts, review comments, agent instruction files, and comments that explain workarounds. Group the mistakes into classes. A class counts once it has happened twice.

## Fix each class at the highest level that works

1. **Eliminate it with architecture.** Give each piece of state one owner and each task one supported way. Hide internals so the wrong import fails. Replace hand-synced lists with one source of truth. Delete old ways and dead code an agent would copy.
2. **Enforce it with types so the bad state can't be written.** If bad code still compiles, add a lint or CI check whose error names the file, type, or function to use instead. If the pattern is already common, fail only when a change adds more.
3. **Test the behavior.** Fix or delete any test that still passes when the behavior it checks breaks, or that fails when only the internals change.
4. **Write docs or agent rules last, only for judgment calls.** Nothing fails when an agent skips them.

## Fix and prove

Then fix the most frequent classes now, one commit each. Prove each new check fails on a real past mistake. Run the same command locally and in CI. Exceptions go on the offending line with a reason, an expiry date, and a human's approval. A new or changed check is a guard change (`AGENTS.md` section 15), so get its sign-off before you make it.

## Keep the rule table

Last, keep `docs/agents/rule-table.md`, which pairs each rule with what enforces it, up to date. When the operator corrects you, fix the mistake and add the rule. If the rule was already there and nothing enforces it, that's a repeat, so fix it at the highest level in the same change. Drop a rule once its mistake can't happen.

**Reply:** each class with its evidence, the level you picked, and why a higher level didn't work.
