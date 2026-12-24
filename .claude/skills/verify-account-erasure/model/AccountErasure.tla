---------------------------- MODULE AccountErasure ----------------------------
\* Account erasure (BE-04) racing with in-flight requests and a financial-data
\* reset of the same user. Every action names the code it stands for; paths are
\* from the repo root.
\*
\*   Erasure  apps/backend/src/modules/privacy/account-deletion.service.ts
\*            AccountDeletionService.deleteAccount, steps (b) and (b2)
\*   Lock     apps/backend/src/modules/privacy/user-data-lock.ts lockUserData
\*   Guard    apps/backend/src/auth/auth.guard.ts (isErased before the handler)
\*   Fence    apps/backend/src/modules/privacy/user-data-write-fence.ts
\*            UserDataWriteFence: the shared lockUserData and the tombstone
\*            recheck at the start of every transaction of a signed-in request
\*   Reset    apps/backend/src/modules/profile/user-profile.service.ts
\*            UserProfileService.resetFinancialData
\*   Partner  the OTHER person accepting this user's invitation, whose request
\*            writes a row that names this user:
\*            apps/backend/src/modules/household/household.service.ts accept
\*            (household_members, E34 C3) and
\*            apps/backend/src/modules/billing/plus-sharing.service.ts
\*            acceptInvitation (plus_members.payer_user_id)
\*   Job      a write about this user with no signed-in request, so no AuthGuard
\*            and no write fence: the Stripe and RevenueCat webhooks
\*            (modules/billing), the check-in reminder and legal notice senders
\*            and the news list's site sign-up claim
\*
\* Abstraction: one user. The registry tables (user-data-registry.ts) are two
\* tables swept in order, between household_members and the linked tables; each DELETE statement is one step. A request is any
\* authenticated write that inserts a row of the user's in its own transaction;
\* only its commit matters, because a DELETE under READ COMMITTED never sees an
\* uncommitted insert. Erasure deletes take effect at the statement: nothing in
\* the model reads rows, so that is the same as at commit. Failures, rollbacks
\* and the WorkOS step (c), (d) are out of scope.
\*
\* Households (E34 C3): the first table is household_members (leaveHousehold,
\* before sweep). The last stands for USER_LINKED_TABLES: plus_members,
\* plus_invitations and split_people (forgetSplitCosts, then sweepLinked, after
\* sweep). Steps (b) and (b2) both clear every table, so a row committed
\* anywhere after (b2) passed would survive. The user's own
\* join, leave and share are ordinary fenced requests (leave deletes and share
\* updates the user's existing row, so neither can add one; join inserts and is
\* RequestLockedWrite on table 1), and so are their Split costs joins (table 4:
\* no other member's request ever sets split_people.member_user_id to them).
\* A partner's request passes its own AuthGuard and fence, so this user's
\* tombstone is checked only by accept's own lockUserDataShared on this user and
\* its isErasedForWrite(inviter) or isErasedIn(payer) inside that lock. A job has
\* neither, so it takes the same lock and asks isErasedIn itself.

EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS
    Requests,         \* in-flight authenticated requests (model values)
    ResetTakesLock,   \* resetFinancialData takes lockUserData (code: TRUE)
    SecondSweep,      \* deleteAccount runs the straggler sweep (b2) (code: TRUE)
    RequestsLock,     \* writes take the shared lockUserData and recheck (code: TRUE)
    Partners,         \* the other person's in-flight accepts (model values)
    PartnerLocksUser, \* accept locks this user (shared) and rechecks their tombstone (code: TRUE)
    Jobs,             \* webhooks and background senders writing this user's rows (model values)
    JobsLockUser      \* they lock this user (shared) and recheck the tombstone (code: TRUE)

Tables == <<"household_members", "accounts", "profile", "linked">>   \* leaveHousehold, USER_DATA_REGISTRY order, sweepLinked
TableIds == 1..Len(Tables)
StragglerTables == TableIds   \* (b2) runs leaveHousehold, sweep, forgetSplitCosts and sweepLinked again
HouseholdTable == 1
ProfileTable == 3
LinkedTable == 4
Outsiders == Partners \cup Jobs   \* writers whose own AuthGuard and fence, if any, are not this user's
Writers == Requests \cup Outsiders \cup {"existing", "reset"}
LocksUser(w) == IF w \in Partners THEN PartnerLocksUser ELSE JobsLockUser
\* A partner writes a membership (household or Plus); a job a registry row.
OutsiderTables(w) == IF w \in Partners THEN {HouseholdTable, LinkedTable} ELSE TableIds \ {HouseholdTable, LinkedTable}

VARIABLES
    ePc,        \* erasure: "idle" | "sweep1" | "sweep2" | "done"
    eIdx,       \* next table the current sweep deletes from
    tombstone,  \* the tombstone has committed, so isErased answers true
    lock,       \* exclusive pg_advisory_xact_lock on user-data:<id>: "none" | "erasure" | "reset"
    shared,     \* requests, partners and jobs holding pg_advisory_xact_lock_shared on the same key
    rows,       \* committed rows of the user's, by table and writer
    late,       \* rows committed after the straggler sweep passed their table
    rPc,        \* request: "start" | "passed" | "locked" | "checked" | "done" | "refused"
    sPc,        \* reset: "start" | "prechecked" | "locked" | "checked" | "done" | "refused"
    pPc         \* partner or job: "start" | "locked" | "checked" | "done" | "refused"

vars == <<ePc, eIdx, tombstone, lock, shared, rows, late, rPc, sPc, pPc>>

TypeOK ==
    /\ ePc \in {"idle", "sweep1", "sweep2", "done"}
    /\ eIdx \in 1..(Len(Tables) + 1)
    /\ tombstone \in BOOLEAN
    /\ lock \in {"none", "erasure", "reset"}
    /\ shared \subseteq (Requests \cup Outsiders)
    /\ (lock # "none" => shared = {})
    /\ rows \in [TableIds -> SUBSET Writers]
    /\ late \in [TableIds -> SUBSET Writers]
    /\ rPc \in [Requests -> {"start", "passed", "locked", "checked", "done", "refused"}]
    /\ sPc \in {"start", "prechecked", "locked", "checked", "done", "refused"}
    /\ pPc \in [Outsiders -> {"start", "locked", "checked", "done", "refused"}]

Init ==
    /\ ePc = "idle"
    /\ eIdx = 1
    /\ tombstone = FALSE
    /\ lock = "none"
    /\ shared = {}
    /\ rows = [t \in TableIds |-> {"existing"}]
    /\ late = [t \in TableIds |-> {}]
    /\ rPc = [r \in Requests |-> "start"]
    /\ sPc = "start"
    /\ pPc = [p \in Outsiders |-> "start"]

\* The straggler sweep (b2) has already deleted from table t.
SweptLate(t) == t \in StragglerTables /\ (ePc = "done" \/ (ePc = "sweep2" /\ t < eIdx))

\* A commit of one row by writer w into table t.
Commit(w, t) ==
    /\ rows' = [rows EXCEPT ![t] = @ \cup {w}]
    /\ late' = IF SweptLate(t) THEN [late EXCEPT ![t] = @ \cup {w}] ELSE late

\* Nobody holds the lock, in either mode: an exclusive request can be granted.
Free == lock = "none" /\ shared = {}

-----------------------------------------------------------------------------
\* Erasure: deleteAccount

\* (b) transaction, first statement: lockUserData(manager, userId).
EraseLock ==
    /\ ePc = "idle" /\ Free
    /\ lock' = "erasure" /\ ePc' = "sweep1" /\ eIdx' = 1
    /\ UNCHANGED <<tombstone, shared, rows, late, rPc, sPc, pPc>>

\* (b) sweep(): one DELETE per registry table, children first.
EraseSweep ==
    /\ ePc = "sweep1" /\ eIdx <= Len(Tables)
    /\ rows' = [rows EXCEPT ![eIdx] = {}]
    /\ eIdx' = eIdx + 1
    /\ UNCHANGED <<ePc, tombstone, lock, shared, late, rPc, sPc, pPc>>

\* (b) tombstone insert and commit: isErased now answers true, the lock is freed.
EraseCommit ==
    /\ ePc = "sweep1" /\ eIdx > Len(Tables)
    /\ tombstone' = TRUE /\ lock' = "none"
    /\ ePc' = IF SecondSweep THEN "sweep2" ELSE "done"
    /\ eIdx' = 1
    /\ UNCHANGED <<shared, rows, late, rPc, sPc, pPc>>

\* (b2) the straggler sweep, in its own transaction, no lock.
EraseStragglerSweep ==
    /\ ePc = "sweep2" /\ eIdx <= Cardinality(StragglerTables)
    /\ rows' = [rows EXCEPT ![eIdx] = {}]
    /\ eIdx' = eIdx + 1
    /\ UNCHANGED <<ePc, tombstone, lock, shared, late, rPc, sPc, pPc>>

EraseFinish ==
    /\ ePc = "sweep2" /\ eIdx > Cardinality(StragglerTables)
    /\ ePc' = "done"
    /\ UNCHANGED <<eIdx, tombstone, lock, shared, rows, late, rPc, sPc, pPc>>

-----------------------------------------------------------------------------
\* In-flight request: AuthGuard, then the handler's write.

\* AuthGuard: the AuthGate's erased answer (one statement that also reads the
\* beta membership and the terms; any failure of it is a 503) refuses once the
\* tombstone has committed.
RequestGuard(r) ==
    /\ rPc[r] = "start"
    /\ rPc' = [rPc EXCEPT ![r] = IF tombstone THEN "refused" ELSE "passed"]
    /\ UNCHANGED <<ePc, eIdx, tombstone, lock, shared, rows, late, sPc, pPc>>

\* Broken variant only (RequestsLock = FALSE): the handler's insert commits with
\* no lock and no recheck, as the code did before the write fence (finding F1).
RequestWrite(r, t) ==
    /\ ~RequestsLock
    /\ rPc[r] = "passed"
    /\ Commit(r, t)
    /\ rPc' = [rPc EXCEPT ![r] = "done"]
    /\ UNCHANGED <<ePc, eIdx, tombstone, lock, shared, sPc, pPc>>

\* UserDataWriteFence.afterTransactionStart, first statement of the write's
\* transaction: tryLockUserDataShared. Granted while no erasure or reset holds
\* the exclusive lock; other requests of the user hold it alongside. The /mcp
\* audit row (runAsUserRequest with waitForLock) takes lockUserDataShared and
\* waits instead: the same step, taken once the lock is free; its lock_timeout
\* ends in a refusal, which RequestBusy covers.
RequestLock(r) ==
    /\ RequestsLock /\ rPc[r] = "passed" /\ lock = "none"
    /\ shared' = shared \cup {r} /\ rPc' = [rPc EXCEPT ![r] = "locked"]
    /\ UNCHANGED <<ePc, eIdx, tombstone, lock, rows, late, sPc, pPc>>

\* The same try when the lock is busy: an erasure or reset holds or waits for
\* the exclusive lock, so the write is refused (503) without waiting. Allowed
\* at any time here, which covers a queued exclusive request the model does not
\* track; a refusal writes nothing.
RequestBusy(r) ==
    /\ RequestsLock /\ rPc[r] = "passed"
    /\ rPc' = [rPc EXCEPT ![r] = "refused"]
    /\ UNCHANGED <<ePc, eIdx, tombstone, lock, shared, rows, late, sPc, pPc>>

\* The fence's second statement: isErasedForWrite, inside the lock. A refusal
\* (410) rolls the transaction back, which frees the lock.
RequestRecheck(r) ==
    /\ rPc[r] = "locked"
    /\ IF tombstone
         THEN rPc' = [rPc EXCEPT ![r] = "refused"] /\ shared' = shared \ {r}
         ELSE rPc' = [rPc EXCEPT ![r] = "checked"] /\ UNCHANGED shared
    /\ UNCHANGED <<ePc, eIdx, tombstone, lock, rows, late, sPc, pPc>>

\* The handler's insert, in the same transaction, and its commit (frees the lock).
RequestLockedWrite(r, t) ==
    /\ rPc[r] = "checked"
    /\ Commit(r, t)
    /\ shared' = shared \ {r} /\ rPc' = [rPc EXCEPT ![r] = "done"]
    /\ UNCHANGED <<ePc, eIdx, tombstone, lock, sPc, pPc>>

-----------------------------------------------------------------------------
\* Reset: resetFinancialData

\* isErased before the transaction.
ResetPrecheck ==
    /\ sPc = "start"
    /\ sPc' = IF tombstone THEN "refused" ELSE "prechecked"
    /\ UNCHANGED <<ePc, eIdx, tombstone, lock, shared, rows, late, rPc, pPc>>

\* Transaction, first statement: lockUserData(manager, userId).
ResetLock ==
    /\ sPc = "prechecked"
    /\ IF ResetTakesLock THEN Free /\ lock' = "reset" ELSE UNCHANGED lock
    /\ sPc' = "locked"
    /\ UNCHANGED <<ePc, eIdx, tombstone, shared, rows, late, rPc, pPc>>

\* isErased(userId, manager) inside the lock; a refusal rolls back and frees it.
ResetCheck ==
    /\ sPc = "locked"
    /\ IF tombstone
         THEN /\ sPc' = "refused"
              /\ lock' = IF lock = "reset" THEN "none" ELSE lock
         ELSE sPc' = "checked" /\ UNCHANGED lock
    /\ UNCHANGED <<ePc, eIdx, tombstone, shared, rows, late, rPc, pPc>>

\* profileRepo.save(profile) and commit.
ResetWrite ==
    /\ sPc = "checked"
    /\ Commit("reset", ProfileTable)
    /\ lock' = IF lock = "reset" THEN "none" ELSE lock
    /\ sPc' = "done"
    /\ UNCHANGED <<ePc, eIdx, tombstone, shared, rPc, pPc>>

-----------------------------------------------------------------------------
\* Partner: the other person accepts this user's invitation (household.service.ts
\* accept, plus-sharing.service.ts acceptInvitation). Its transaction runs under
\* the partner's own fence; for this user it takes lockUserDataShared (both ids,
\* sorted), then isErasedForWrite(inviter) or isErasedIn(payer).
\*
\* Job: stripe-webhook.service.ts checkUserFence, revenuecat-webhook.service.ts
\* fenceUser, check-in-reminder.sender.ts claim, legal-notices.service.ts claim,
\* news-store.ts claimSiteRow. Each takes the shared lock and then asks
\* isErasedIn, in the transaction of its write. The steps are a partner's.

\* lockUserDataShared (a sender tries it instead: tryLockUserDataShared): granted
\* only while no erasure or reset holds the lock.
OutsiderLock(p) ==
    /\ LocksUser(p) /\ pPc[p] = "start" /\ lock = "none"
    /\ shared' = shared \cup {p} /\ pPc' = [pPc EXCEPT ![p] = "locked"]
    /\ UNCHANGED <<ePc, eIdx, tombstone, lock, rows, late, rPc, sPc>>

\* Its lock_timeout ends in a refusal, the sender's try fails, or the partner's
\* own fence refuses: nothing written.
OutsiderBusy(p) ==
    /\ pPc[p] = "start"
    /\ pPc' = [pPc EXCEPT ![p] = "refused"]
    /\ UNCHANGED <<ePc, eIdx, tombstone, lock, shared, rows, late, rPc, sPc>>

\* The tombstone read inside the lock: 410 for a partner (rolled back), an event
\* or a send that writes nothing about the user for a job.
OutsiderRecheck(p) ==
    /\ pPc[p] = "locked"
    /\ IF tombstone
         THEN pPc' = [pPc EXCEPT ![p] = "refused"] /\ shared' = shared \ {p}
         ELSE pPc' = [pPc EXCEPT ![p] = "checked"] /\ UNCHANGED shared
    /\ UNCHANGED <<ePc, eIdx, tombstone, lock, rows, late, rPc, sPc>>

\* The insert (or the update that gives a row to this user: a RevenueCat transfer,
\* the news claim), and commit (frees the lock).
OutsiderWrite(p, t) ==
    /\ pPc[p] = "checked"
    /\ Commit(p, t)
    /\ shared' = shared \ {p} /\ pPc' = [pPc EXCEPT ![p] = "done"]
    /\ UNCHANGED <<ePc, eIdx, tombstone, lock, rPc, sPc>>

\* Broken variants only (PartnerLocksUser or JobsLockUser = FALSE): the write
\* commits with no lock on this user and no tombstone recheck.
OutsiderWriteNoLock(p, t) ==
    /\ ~LocksUser(p) /\ pPc[p] = "start"
    /\ Commit(p, t)
    /\ pPc' = [pPc EXCEPT ![p] = "done"]
    /\ UNCHANGED <<ePc, eIdx, tombstone, lock, shared, rPc, sPc>>

-----------------------------------------------------------------------------

Finished ==
    /\ ePc = "done"
    /\ \A r \in Requests : rPc[r] \in {"done", "refused"}
    /\ sPc \in {"done", "refused"}
    /\ \A p \in Outsiders : pPc[p] \in {"done", "refused"}
    /\ UNCHANGED vars

Next ==
    \/ EraseLock \/ EraseSweep \/ EraseCommit \/ EraseStragglerSweep \/ EraseFinish
    \/ \E r \in Requests : RequestGuard(r)
    \/ \E r \in Requests, t \in TableIds : RequestWrite(r, t)
    \/ \E r \in Requests : RequestLock(r)
    \/ \E r \in Requests : RequestBusy(r)
    \/ \E r \in Requests : RequestRecheck(r)
    \/ \E r \in Requests, t \in TableIds : RequestLockedWrite(r, t)
    \/ ResetPrecheck \/ ResetLock \/ ResetCheck \/ ResetWrite
    \/ \E p \in Outsiders : OutsiderLock(p) \/ OutsiderBusy(p) \/ OutsiderRecheck(p)
    \/ \E p \in Outsiders : \E t \in OutsiderTables(p) : OutsiderWrite(p, t) \/ OutsiderWriteNoLock(p, t)
    \/ Finished

Spec == Init /\ [][Next]_vars

-----------------------------------------------------------------------------
\* Properties

\* The promise: once an erasure has finished, none of the user's rows remain.
ErasureLeavesNothing ==
    ePc = "done" => \A t \in TableIds : rows[t] = {}

\* A reset never leaves a profile row behind an erasure.
ResetNeverOutlivesErasure ==
    ePc = "done" => \A t \in TableIds : "reset" \notin rows[t]

\* Every row still there after an erasure was committed after the straggler
\* sweep had already passed its table: (b2) catches all earlier stragglers.
StragglerSweepCatchesEarlierWrites ==
    ePc = "done" => \A t \in TableIds : rows[t] \subseteq late[t]

=============================================================================
