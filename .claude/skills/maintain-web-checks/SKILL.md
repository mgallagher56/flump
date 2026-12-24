---
name: maintain-web-checks
description: Upkeep for the verify-flump skill, so its feature map matches the app. Reads the source behind every feature, drives every feature live, and ships only proven corrections. Use when a web area is added or changes how it is used, and before a launch.
---

# Maintain the web checks

This is this repo's copy of pstack's `maintain-verification-skill` skill, version 0.15.51, by Lauren Tan, under the [MIT licence](../../../docs/agents/pstack-licence.txt). The owner approved Claude starting it on 24 December 2026. Where it and `AGENTS.md` or `.agents/rules/` differ, the repo wins.

A feature map rots the moment the app changes. This skill is the upkeep loop for `.claude/skills/verify-flump`. The unit of rigor is the feature, not every sentence: cover every feature file from source and exercise every feature live, without terminalising every bullet.

## Outcomes

Pick one, and say which:

- **clean**: every feature got source and live coverage; nothing worth shipping. No branch, no PR.
- **changed**: one PR ships proven doc, harness, or map corrections.
- **blocked**: coverage could not finish or a proven fix could not ship safely. Say exactly what blocked it.

## Edit scope

Only edit the verification skill's own directory (its SKILL.md, features/, and any harness scripts it owns). Never edit product code during a run: a behavior the map describes that the app no longer does is either doc drift (fix the map) or a product regression (report it, don't paper over it in docs).

## Pass

0. **The target** is `.claude/skills/verify-flump`: its `SKILL.md`, `features/`, `journeys/` and `scripts/`. After one area changes, steps 2 and 4 may cover that area alone. Say so, and do not call the outcome clean for the rest.

1. **Index hygiene.** Read the feature map README and glob its sibling files. Fix missing, extra, duplicate, or dead entries. Lightweight; no generated inventory.

2. **Source wave.** One read-only `explorer` subagent on `sonnet` per feature file, or per few related files, launched concurrently. Each explains "how does this user-facing feature work?" from source, flags likely doc drift with citations, and returns one concise live-verification recipe. Children never drive the app and never edit files. Return shape: feature summary / source entry points / likely drift or none / one recipe.

3. **Reconcile.** Every feature file has a returned summary. Merge overlapping recipes into as few app states as practical. Spot-check cited drift; don't re-prove clean claims. Sweep recent churn for user-facing surfaces missing from the map, and require a concrete source path before calling one missing.

4. **Live pass.** Required even when source looks clean. It runs a full local stack, so get a slot from the coordinator first (`AGENTS.md` section 5). You do all the driving yourself; follow the verification skill's own launch model: one long-lived instance driven serially for servers and UIs, or a fresh isolated session per drive for short-lived CLIs (the skill's Launch section decides, not this one). Exercise every feature at least once, and hold three invariants the whole pass, whatever the failure: (1) never drive an instance you haven't health-checked since it last did something surprising: doctor before the first drive, doctor on each fresh session where sessions are the unit, doctor again after any failed drive, and where doctor can't see the failure (a wedged UI state on a healthy process), reset to a known state or relaunch rather than hoping; (2) evidence captured so far survives every cleanup, checked at its named location, not assumed; (3) nothing a drive started outlives that drive's usefulness: failed-iteration residue is cleaned whether the session is stuck, exited, or shared (for a shared instance, clean the residue, not the instance). A doctor failure caused by skill drift is drift: fix it under edit scope and retry once (restart whatever the fix invalidated, nothing more) before calling the pass `blocked`. A feature that can't be reached is `verified-unreachable` only with the concrete prerequisite (auth, entitlement, OS, external state) and the route attempted; if the map omits that prerequisite, that's drift. Any harness fix from triage gets re-driven live before it ships. Final teardown happens after the last drive of the run (including those re-proofs), so nothing outlives the run (evidence stays, per the skill).

5. **Triage.** Wrong or missing user-POV description means doc drift, fix it. Working behavior the harness can't drive means harness gap, fix it; keep scripts executable and document how to run them in the skill body. App behavior that's actually broken means product gap; record it for the user, keep it out of this PR.

6. **Ship or stop.** For changed: one PR of proven corrections, re-read every changed file first. For clean or blocked: no PR, report the outcome and the coverage honestly.

Keep concise run notes (features covered, unreachable prerequisites, confirmed drift, outcome) in a scratch location; don't commit them.
