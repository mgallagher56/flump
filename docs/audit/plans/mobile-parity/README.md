# What the phone app still lacks

One file for each web change that a phone user would notice and the phone app does not have yet. An empty folder (this file aside) means nothing has fallen behind since 22 December 2026. Older gaps are the rows of [E12-mobile-parity-log.md](../E12-mobile-parity-log.md) marked "Not started", "In progress", "In the plan" or "Part done"; some rows there are repeated, so change every copy.

A shared flow is one the phone app has or will have: sign-in, the monthly check-in, navigation, net worth, accounts, budget and the other app pages, settings, loading, empty and error states, shared components, tokens, formatting, fixed wording, and the `/v1` API the app calls.

- **The phone changes in the same PR:** add nothing. The PR is the record.
- **The phone does not match yet, or matches in part:** add one file, named for the change, such as `net-worth-history-filter.md`. No date or PR number in the name.
- **The phone will differ on purpose:** that is not a gap. Record it where the screen is specified, in [CROSS-PLATFORM](../../../ux/CROSS-PLATFORM.md) or the slice's plan.
- **A PR that closes a gap** deletes its file. A PR that closes part of it changes the file.
- **A gap that changes what a slice must build** also corrects the slice's plan in the same PR.
- **At the end of each design round** the re-sweep session compares the merged PRs with this folder and adds a file for any gap that is missing.
- Refactors, tests, web-only layout, marketing pages and backend internals get no file.

Why files and not a table: every open PR added a row to the end of one table, so each merge made the others conflict.

## What a file says

```md
# Net worth history can be filtered by account

- **Web change:** what changed, for a person using the app
- **PR:** #1234
- **Phone change:** what the phone app must do to match
- **Slice:** S11, or the plan that carries the work
- **State:** Not started
```
