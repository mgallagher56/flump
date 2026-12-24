---
name: design-first
description: Sketch types, signatures and module boundaries in two different shapes before writing code, and pick one. Use when a new area, module or shared type has no shape to copy in the repo, or when starting to code would lock in the wrong shape.
---

# Design first

This is this repo's copy of pstack's `architect` skill, version 0.15.51, by Lauren Tan, under the [MIT licence](../../../docs/agents/pstack-licence.txt). The owner approved Claude starting it on 24 December 2026. Where it and `AGENTS.md` or `.agents/rules/` differ, the repo wins.

Before writing code, trace every system the change touches, then sketch two different shapes for it (types, signatures, module boundaries) and pick the one where each piece of state has one owner, each task has one way to do it, and callers need to know least. Redesign instead of patching if workarounds repeat. The laws on colocated components (`AGENTS.md` section 1) and one home per value (section 16) hold for every shape.

## A large or contested design

Run several designers on the same task instead of sketching alone. It costs several agents, so keep it for hard choices.

1. **Frame.** State what each designer must produce, and write 3 to 6 criteria that a design can be scored on. Designers see the task, not the criteria.
2. **Fan out.** Spawn one designer for each entry on the `arena runners` line in `.claude/rules/pstack-models.md`, all in one message, each with its own worktree or folder. Each returns its design and a short rationale: what else it considered and what it rejected. If one returns nothing, go on without it and say so.
3. **Cross-judge.** Spawn one read-only judge from the `arena cross-judge pool` line. It scores every design on each criterion, by neutral label, and recommends a base.
4. **Pick.** Read every design end to end and score it yourself, criterion by criterion, before you read the judge's verdict. If you disagree, one of you is biased or a criterion is unclear, so read the rationales again. Pick the base that a future maintainer can extend most easily without breaking its invariants. When two tie, take the smaller interface.
5. **Graft.** Take the one or two things worth having from each losing design and work them into the base by hand. If all the designs agree, say so and use the shared shape. If they differ wildly, the task was framed too loosely: reframe it and run again.
6. **Verify** the result by running something, such as a type check or a small prototype, not by reading it.

**Reply:** the design, the base and why, what was grafted from where, what was rejected and why, the judge's verdict, and the check you ran.
