# pstack model configuration

One line per role, matching the owner's `/pstack:setup-pstack` choices of 11 December 2026, with `fable` added for planning and judging on 23 December 2026. pstack reads these over its own defaults.

```text
# defaults: 3
# budget: medium (high), with the owner's override that no role runs above medium effort
feature, refactoring: opus medium
bug-fix: opus medium
perf-issue: opus medium
hillclimb: opus medium
judgment and prose: fable medium
arena runners: fable medium, opus medium, opus medium
arena cross-judge pool: fable medium
swarm workers: opus medium
interrogate reviewers: opus medium, opus medium, opus medium
```

- Never use `inherit-parent` or `auto`, or leave `model` out: `.claude/hooks/require-model.sh` refuses the spawn.
- `fable` is for plans, designs and verdicts only. Work under `judgment and prose` that only writes text (docs, PR descriptions, commit messages) runs on `opus medium`, and so do all code and code review.
- Where pstack and `AGENTS.md` or `.agents/rules/` differ, the repo wins. In particular: AGENTS.md section 6 picks the model (`sonnet` for smaller fixes), merges are rebase merges and never `--squash`, PR descriptions follow this repo's format, guard changes need sign-off, and an independent review is always required.
