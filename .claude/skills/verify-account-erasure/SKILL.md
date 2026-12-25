---

name: verify-account-erasure
description: Model-check account erasure against in-flight requests and the financial-data reset with TLA+. Use when a change touches AccountDeletionService.deleteAccount, lockUserData, the AuthGuard erased-account check, resetFinancialData, the order of USER_DATA_REGISTRY, USER_LINKED_TABLES, or a webhook, job or another person's request that writes rows about a user, or when asked whether an erased user's data can survive or come back.
---

# Verify account erasure

A TLA+ model of account erasure (BE-04), checked with TLC over every order of steps. It tells you whether a change to erasure, the user-data lock, the AuthGuard check or the reset can leave an erased user's rows behind.

- **Property:** when an erasure has finished, none of the user's rows are left in the database.
- **Harm if it breaks:** a person told their account is erased still has personal financial data stored, which breaks the erasure promise (UK GDPR Article 17).
- **Scope:** only the order of steps in the account-deletion service (`deleteAccount`) against requests, the reset, another person's request that names the user, and webhooks and background jobs. It does not cover the rest of the privacy module (export, retention purge, the registry's contents, consents).

A race this finds in `account-deletion.service.ts` or the write fence is a privacy finding. Report it to the coordinator with the counterexample, and do not fix product code in the same lane.

## Does my change touch it?

Run the check if your diff touches any code in the coverage record below. Also run it if a new code path writes user rows without the write fence (outside a signed-in request and not in `runAsUserRequest`, or outside a transaction), if one person's request writes a row that names another person, if a write takes `lockUserData`, or if code runs `withoutWriteFence`. If none applies, you do not need to run it. A new `withoutWriteFence` caller also fails `check:laws` until it is added, with its reason, to `scripts/backend-laws/check-write-fence-exemptions.ts`.

## Run

The toolchain is dev-only and installed per user by mise. It is not a product, CI or Docker dependency. Set it up once:

```bash
brew install mise
```

```bash
mise install java@temurin-25 'http:tla2tools[url=https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar,checksum=sha256:936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88]@1.7.4'
```

Confirm the install: the first command prints a Temurin 25 version, and the second lists `tla2tools.jar`. mise verified the jar's checksum during the install.

```bash
"$(mise which java --tool java@temurin-25)" -version
```

```bash
ls "$(mise where 'http:tla2tools[url=https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar,checksum=sha256:936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88]@1.7.4')"
```

Then run the check from the repo root. It takes about 10 seconds, and `check.sh` pins the same versions and checksum:

```bash
sh .claude/skills/verify-account-erasure/check.sh
```

Each line says `ok` or `FAIL`. The script exits 0 only when every config gives its expected result:

| Config (`model/`)               | What it checks                                                                                                         | Expected                                      |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `current.cfg`                   | The code as it is: `ErasureLeavesNothing`, `ResetNeverOutlivesErasure`, `StragglerSweepCatchesEarlierWrites`, `TypeOK` | pass                                          |
| `promise.cfg`                   | The code against the full promise alone, `ErasureLeavesNothing`                                                        | pass                                          |
| `broken-writes-no-fence.cfg`    | Writes without the write fence (the code before F1, or a future unfenced writer)                                       | `ErasureLeavesNothing` violated: F1           |
| `broken-reset-no-lock.cfg`      | Reset without `lockUserData`                                                                                           | `ResetNeverOutlivesErasure` violated          |
| `broken-no-straggler-sweep.cfg` | `deleteAccount` without step (b2), with unfenced writes (a future job, say)                                            | `StragglerSweepCatchesEarlierWrites` violated |
| `broken-partner-no-lock.cfg`    | The other person's household or Plus accept writes this user's row with no lock on them and no tombstone recheck       | `ErasureLeavesNothing` violated               |
| `broken-job-no-lock.cfg`        | A webhook or background sender writes this user's rows with no lock on them and no tombstone recheck                   | `ErasureLeavesNothing` violated               |

The `broken-` configs show that the rules can fail. If any of them passes, the model can no longer see the bug it guards against, so fix the model. Pass config names to run only those, for example `check.sh current promise`.

Read every result, pass or fail. For a violation, take the shortest path from TLC's error trace and tell it step by step in this repo's words (`deleteAccount`, the tombstone, the AuthGuard). A person can also type `/pstack:statechart` on `model/AccountErasure.tla` and the config, which Claude cannot start: for a pass it draws how erasure, requests and the reset move between states. Use one request (`Requests = {r1}`) in a scratch copy of the config so the chart stays readable.

## Real bug or modelling error?

When a result changes, open the actions in the counterexample and compare each one with the code it names in its comment in `AccountErasure.tla`.

- **Real bug:** every step in the path is something the code allows, and in the code each indivisible step is one statement or one commit. Report it with the path. Do not change product code or weaken a rule unless the owner asks.
- **Modelling error:** a step the code cannot take (for example, a write after a refusal), or two code statements merged into one step. Fix the model so it matches the code, then run again.

## Intended changes

If your change alters behaviour that the model describes, update the matching action and its code comment in the same PR. Examples: a new sweep, a lock taken by writes, or a new tombstone check. Run the check again and update the table above if an expected result changes. If a change brings F1 back, `promise.cfg` and `current.cfg` fail with the same path as `broken-writes-no-fence.cfg`.

## Coverage record

Sync commit: the commit on `main` titled `feat(imports): discard a waiting import without saving any of it`. Find it with:

```bash
sync=$(git log -1 --format=%H --fixed-strings --grep="feat(imports): discard a waiting import without saving any of it")
```

Name the sync commit by its title, not its hash, and pick one that is already on `main`: a PR is squashed as it merges, so neither the hashes nor the commit titles on its branch reach `main` (`bun scripts/check-skill-sync-commits.ts`, in `check:laws`, fails on a hash). At that commit, the model was confirmed to describe this code:

| Model action                                                                       | Code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `EraseLock`, `EraseSweep`, `EraseCommit`                                           | `apps/backend/src/modules/privacy/account-deletion.service.ts`, `deleteAccount` (run `withoutWriteFence`) step (b): `lockUserData`, then `removeAll`, whose steps and tables come from `FLUMP_USER_DATA` (`flump-user-data.ts`): `leaveHousehold` (`household-leave.ts`: the person's household and open invitation; the first table), `sweep` (the registry), `forgetSplitCosts` (`split-costs-leave.ts`), `forgetViewedAccess` (`view-access-leave.ts`: ends the view-only access the person was given and clears their id) and `sweepLinked` (`USER_LINKED_TABLES`; together the last table), the RevenueCat clean-up queue, the tombstone insert, commit                                                 |
| `EraseStragglerSweep`, `EraseFinish`                                               | the same file, `deleteAccount` step (b2): `removeAll` again, in its own transaction                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `Tables` (four, in order)                                                          | `household_members`; two that stand for `USER_DATA_REGISTRY` in `apps/backend/src/product/user-data-registry.ts`, one `DELETE` per table; one that stands for the rest of `USER_LINKED_TABLES` (`plus_members`, `plus_invitations`, `split_people`, `view_accesses`)                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Lock (`lock` exclusive, `shared`)                                                  | `apps/backend/src/modules/privacy/user-data-lock.ts`, `lockUserData` and `lockUserDataShared`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `RequestGuard`                                                                     | `apps/backend/src/auth/auth.guard.ts`, `canActivate`, the AuthGate's `erased` answer (`apps/backend/src/modules/profile/auth-gate.service.ts`: the tombstone clause of its one statement, with the beta and terms clauses; a failed read is a 503)                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `RequestLock`, `RequestBusy`, `RequestRecheck`                                     | `apps/backend/src/modules/privacy/user-data-write-fence.ts`, `UserDataWriteFence.afterTransactionStart`: `tryLockUserDataShared` (granted, or refused with 503 while an erasure or reset holds or waits for the lock; the `/mcp` audit row waits instead, `runAsUserRequest` with `waitForLock`), then `isErasedForWrite` (`account-deletion.service.ts`)                                                                                                                                                                                                                                                                                                                                                    |
| `RequestLockedWrite`                                                               | any authenticated handler's or `/mcp` insert of a user row (`apps/backend/src/modules/agent/mcp-imports.adapter.ts`, `mcp.service.ts` `recordAudit`, `mcp-oauth-connection.service.ts` `createPending`), or an update that sets a user column (joining a Split costs group), in the fenced transaction (`beforeQuery` refuses an INSERT or MERGE, or an UPDATE that sets the user column, outside one), and its commit                                                                                                                                                                                                                                                                                       |
| `RequestWrite`                                                                     | broken variants only: a write with no fence (none in the code today)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `ResetPrecheck`, `ResetLock`, `ResetCheck`, `ResetWrite`                           | `apps/backend/src/modules/profile/user-profile.service.ts`, `resetFinancialData` (its transaction runs `withoutWriteFence`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `OutsiderLock`, `OutsiderBusy`, `OutsiderRecheck`, `OutsiderWrite`, for `Partners` | `apps/backend/src/modules/household/household.service.ts`, `acceptInvitation`: `lockUserDataShared` on both people in sorted order, `isErasedForWrite(inviter)` inside the lock, the two `household_members` inserts and commit (E34 C3); `apps/backend/src/modules/billing/plus-sharing.service.ts`, `acceptInvitation`: the same lock, `isErasedIn(payer)`, the `plus_members` insert and commit; `apps/backend/src/modules/view-access/viewed-access.service.ts`, `open`: the same lock, `isErasedForWrite` of both people, the update that names the viewer on the row and commit                                                                                                                        |
| The same, for `Jobs`                                                               | writes with no signed-in request, each `lockUserDataShared` (the senders `tryLockUserDataShared`) then `isErasedIn` in the write's own transaction: `apps/backend/src/modules/billing/stripe-webhook.service.ts` `checkUserFence`; `apps/backend/src/modules/billing/revenuecat-webhook.service.ts` `fenceUser` (a transfer locks everyone it names, then checks the person who receives the grants; an event that names nobody known checks the grant's holder the same way); `apps/backend/src/modules/check-in-reminders/check-in-reminder.sender.ts` and `apps/backend/src/modules/legal-notices/legal-notices.service.ts`, `claim`; `apps/backend/src/modules/news-emails/news-store.ts` `claimSiteRow` |
| `OutsiderWriteNoLock`                                                              | broken variants only: a partner's or a job's write with no lock on the user and no recheck (none in the code)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `StragglerTables`                                                                  | step (b2) runs all four steps of (b)'s sweep again in its own transaction, so it clears every table                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

Check whether the verification needs another look with this command. It lists every covered file, including the `user-data.ts` files the tables are described in, the `/mcp` writers in `apps/backend/src/modules/agent/`, the partners' and jobs' writers and the exemption law:

```bash
git log --oneline "$sync"..HEAD -- apps/backend/src/modules/privacy/account-deletion.service.ts apps/backend/src/modules/privacy/household-leave.ts apps/backend/src/modules/privacy/split-costs-leave.ts apps/backend/src/modules/privacy/erased-in.ts apps/backend/src/product/flump-user-data.ts apps/backend/src/product/user-data-registry.ts 'apps/backend/src/**/*user-data.ts' apps/backend/src/modules/privacy/user-data-lock.ts apps/backend/src/modules/privacy/user-data-write-fence.ts apps/backend/src/auth/auth.guard.ts apps/backend/src/modules/profile/auth-gate.service.ts apps/backend/src/modules/profile/user-profile.service.ts apps/backend/src/modules/agent/mcp-imports.adapter.ts apps/backend/src/modules/agent/mcp.service.ts apps/backend/src/modules/agent/mcp-oauth-connection.service.ts apps/backend/src/modules/household/household.service.ts apps/backend/src/modules/billing/plus-sharing.service.ts apps/backend/src/modules/billing/stripe-webhook.service.ts apps/backend/src/modules/billing/revenuecat-webhook.service.ts apps/backend/src/modules/check-in-reminders/check-in-reminder.sender.ts apps/backend/src/modules/legal-notices/legal-notices.service.ts apps/backend/src/modules/news-emails/news-store.ts apps/backend/src/modules/split-costs/split-costs.service.ts scripts/backend-laws/check-write-fence-exemptions.ts
```

Move the sync commit forward only after you have read those changes and confirmed that the model still describes the code at the new commit, even if the check passes.

## Bounds and assumptions

- One user, two in-flight requests, one partner accept, one job, one reset, one erasure, two registry tables, the household membership table and one linked table. More requests or tables add only more orders of the same steps. The rules are about whether any write commits after a given sweep step, so a bug that needs more than two requests is not expected, but the check does not prove that.
- Postgres READ COMMITTED: a `DELETE` sees only committed rows, so a request's insert counts only when it commits. The model applies erasure deletes at the statement. Nothing in the model reads rows, so that gives the same result as applying them at commit. The fence's recheck needs it too (a REPEATABLE READ snapshot would be taken before the lock wait), so `isErasedForWrite` refuses any other level.
- Shared and exclusive advisory locks are granted in any order the model picks, which covers Postgres's queueing (a shared request waits behind a queued exclusive one).
- Households (E34 C3): the first table is `household_members`, and one partner request stands for the other person accepting this user's household or Plus invitation. The user's own join is an ordinary fenced request on that table; their leave deletes and their share updates an existing row, so neither can add a row and neither is modelled as a writer. `user-data.integration.spec.ts` also races accept against erasure on real Postgres.
- Split costs: a group belongs to everyone in it, so other members keep writing to it after an erasure. None of those writes can name the erased person: only a person's own join sets `split_people.member_user_id` to them, every other write to it clears it, and each change reads the group's people after it has locked the group. This was read in the code, not modelled.
- Not covered: transaction failures and rollbacks (so neither the erasure's and reset's 30 s wait for `lockUserData` nor a fenced write's 5 s wait, which end in a refusal, not a write), retries of `deleteAccount`, the WorkOS steps (c) and (d), the `erasedCache`, the bank consent revoke, updates that hit unique keys while a delete is uncommitted, the per-service `isErased` rechecks (such as `findOrCreateProfile`), and updates that set a blanked user column (in a signed-in request `beforeQuery` refuses one outside a transaction, so the beta invite redemption runs in one and is fenced). `current.cfg` models every writer as fenced: a new writer that takes no fence and no lock of its own is `broken-writes-no-fence.cfg` or `broken-job-no-lock.cfg`, and only the straggler sweep (b2) covers what it commits while (b) runs.

## Findings

**F1 (fixed): a row could be saved after the erasure finished.** `broken-writes-no-fence.cfg` keeps the path:

1. `deleteAccount` takes `lockUserData` and sweeps every table.
2. A request from the same user passes the AuthGuard. `isErased` is still false because the tombstone has not committed.
3. The tombstone commits, the straggler sweep (b2) deletes every table, and `deleteAccount` returns `deleted`.
4. The request's handler commits its insert. The row stays, and the AuthGuard now refuses the user, so nothing in the app reaches or removes it.

The write fence closes it: the insert's transaction takes the shared `lockUserData` first and rechecks the tombstone inside it, so the write either commits before the erasure takes its lock (and is swept) or is refused: with 503 while the erasure holds or waits for the lock, with 410 once it has committed. The backend test `user-data-write-fence.integration.spec.ts` reproduces the path on real Postgres.

Signed-in requests take the fence through `UserDataWriteFenceInterceptor`. `/mcp` is outside the AuthGuard, so its writes (the staging adapter, the audit row and a new connection) run inside `runAsUserRequest` for the token's user. Webhooks and background senders have no signed-in request, so each takes `lockUserDataShared` and asks `isErasedIn` itself, in the transaction of its write; a new one must do the same.
