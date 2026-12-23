# Squash merging and poteto-mode (23 December 2026)

The owner asked: "does it matter if we squash merges in poteto mode?" The coordinator set out the effect on release notes, history and stacked branches, and suggested keeping rebase merges. The owner: "let's allow squash merging then and we'll use poteto mode".

This replaces the rebase-only way of merging. What follows from it was worked out by an agent:

- **A PR is squash merged.** The owner turns on "Allow squash merging" in GitHub. Until then, PRs are rebase merged. Rebase merging stays allowed there.
- **The PR title is the release note.** It must be in commit format, or the release tool leaves it out.
- **Bringing a branch up to date has not changed:** rebase it onto `main`, and never merge `main` into it.
- **`poteto-mode` is the default for code work.** `.claude/rules/pstack-workflow.md` lists where this repo's rules replace its steps.
