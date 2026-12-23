---
name: clear-comments
description: Remove the comments AGENTS.md section 22 refuses from files a change already touches, and fix the code they were excusing. Use when finishing a change to TypeScript or JavaScript, or when asked to clear comments in named files. Use this in place of pstack's no-comments, which deletes the kinds Flump keeps.
---

# Clear comments

Adapted from pstack's `no-comments` (cursor/plugins, version 0.15.51). The difference is what is kept: the four kinds in `AGENTS.md` section 22, which the check recognises by pattern and a person or agent confirms by reading.

## Scope

Only the files the change already touches: `git diff --name-only --diff-filter=d origin/main...HEAD`, plus the working tree. Never the whole repo or a folder nobody is changing, since that would clash with every open pull request. If asked for a wider sweep, say so and stop.

## Steps

1. List the candidates: `bun scripts/check-new-comments.ts --list <files>`. Each line is a file, a line number and a comment outside the four kinds. Anything it does not list stays. The list is a pattern match, so it can name a real one of the four kinds.
2. Spawn the `comment-clearer` agent (`model: opus`) with that list. It deletes comments and reports. It never edits code.
3. Read its diff. Put back a deletion that was not on the list, and any that was hand working, a tax source, a tool's instruction or a one-line note on a shared export, whatever the list said. Reject any change to code.
4. Work through what it flagged, smallest root-cause fix first: a clearer name, a type, a smaller function, or a test that fails without the odd-looking line. Fix only what is inside the scope, and report the rest.
5. A comment that warns ("do not remove", "must stay in this order") goes only once something enforces it. If nothing can in this change, leave it and report it.
6. Run `bun scripts/check-new-comments.ts`, the lint and the tests of the files touched.
7. Report: how many comments went, what was renamed, reshaped or tested in their place, and what is left with the reason.

Lint and type suppressions are not this skill's work (section 15 covers them).
