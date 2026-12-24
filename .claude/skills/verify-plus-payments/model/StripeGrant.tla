------------------------------ MODULE StripeGrant -----------------------------
\* Flump Plus bought on the web: one Stripe subscription, its one
\* entitlement_grants row, and Stripe's events about it handled late, twice, out
\* of order and at the same time. StripeWebhookService takes nothing but the
\* subscription's id from an event: under a lock on that id it reads the
\* subscription back from Stripe and writes what it read. Paths are from the
\* repo root.
\*
\*   Sync     apps/backend/src/modules/billing/stripe-webhook.service.ts,
\*            applyTarget, "sync_subscription"
\*   Checkout the same file, syncSubscription, called by BillingService when a
\*            checkout finds a subscription that Flump does not know about
\*   Dispute  the same file, applyDisputeClosed
\*   Status   apps/backend/src/billing/entitlements.ts,
\*            mapStripeSubscriptionStatus
\*
\* Abstraction: events of a kind are alike, since only the id is used, so an
\* event is <<kind, n>>. A handler is one delivery: take the lock, read Stripe,
\* write and commit. Without the lock its steps mix with other handlers'.
\* current_period_end is not modelled: it is read and written with the status.

EXTENDS Naturals, FiniteSets

CONSTANTS
    Handlers,         \* deliveries being handled at once
    MaxEvents,        \* events Stripe makes, at most
    Lock,             \* pg_advisory_xact_lock on the subscription (code: TRUE)
    ReadsBack,        \* the subscription is read under the lock, not taken from the event (code: TRUE)
    CancelOnLost,     \* a lost dispute cancels the subscription in Stripe (code: TRUE)
    LostSticks,       \* NEVER_REACTIVATE_GUARD (code: TRUE)
    LateMoveWaits,    \* LEAST(people) while past_due (code: TRUE)
    FirstLateIsOne,   \* a row made while past_due counts one person (code: TRUE)
    CanFail           \* the world: a request fails before its commit

Statuses == {"none", "active", "past_due", "canceled"}
NoSub == [status |-> "none", people |-> 1, paidFor |-> 0]
NoRow == [status |-> "none", people |-> 1, lost |-> FALSE]

VARIABLES
    sub,       \* Stripe's truth, and history: the most people a payment has covered
    disputed,  \* a dispute about it was lost
    events,    \* events made; each holds the subscription as it was then
    done,      \* events recorded in billing_events
    row,       \* the entitlement_grants row
    holder,    \* the handler that holds the lock, or "free"
    pc, ev, read

vars == <<sub, disputed, events, done, row, holder, pc, ev, read>>
handlerVars == <<done, row, holder, pc, ev, read>>

NoEvent == [kind |-> "none", n |-> 0, was |-> NoSub]
Init ==
    /\ sub = NoSub /\ disputed = FALSE /\ events = {} /\ done = {}
    /\ row = NoRow /\ holder = "free"
    /\ pc = [h \in Handlers |-> "idle"]
    /\ ev = [h \in Handlers |-> NoEvent]
    /\ read = [h \in Handlers |-> NoSub]

Emit(kind, s) ==
    /\ Cardinality(events) < MaxEvents
    /\ events' = events \cup {[kind |-> kind, n |-> Cardinality(events) + 1, was |-> s]}

-----------------------------------------------------------------------------
\* Stripe

Most(n) == IF n > sub.paidFor THEN n ELSE sub.paidFor
Change(s) == sub' = s /\ Emit("sync", s) /\ UNCHANGED <<disputed, handlerVars>>

Checkout(n) == sub.status = "none" /\ Change([status |-> "active", people |-> n, paidFor |-> n])
\* A move between one and two people, paid at once or with the payment late.
Move(paid) ==
    /\ sub.status = "active"
    /\ LET n == 3 - sub.people IN
       Change([status |-> IF paid THEN "active" ELSE "past_due", people |-> n,
               paidFor |-> IF paid THEN Most(n) ELSE sub.paidFor])
RenewalLate == sub.status = "active" /\ Change([sub EXCEPT !.status = "past_due"])
PaidLate == sub.status = "past_due" /\ Change([sub EXCEPT !.status = "active", !.paidFor = Most(sub.people)])
Cancelled == sub.status \in {"active", "past_due"} /\ Change([sub EXCEPT !.status = "canceled"])
DisputeLost ==
    /\ sub.status /= "none" /\ ~disputed
    /\ disputed' = TRUE /\ Emit("dispute", sub)
    /\ UNCHANGED <<sub, handlerVars>>

-----------------------------------------------------------------------------
\* The backend

\* One delivery starts. Stripe repeats an event, also while the first is handled.
Start(h, e) ==
    /\ pc[h] = "idle" /\ e \notin done
    /\ Lock => holder = "free"
    /\ holder' = IF Lock THEN h ELSE holder
    /\ pc' = [pc EXCEPT ![h] = "locked"] /\ ev' = [ev EXCEPT ![h] = e]
    /\ UNCHANGED <<sub, disputed, events, done, row, read>>

\* A checkout finds the subscription running and brings the row up to date before it
\* answers. No event is recorded.
StartCheckout(h) ==
    /\ pc[h] = "idle" /\ sub.status \in {"active", "past_due"}
    /\ Lock => holder = "free"
    /\ holder' = IF Lock THEN h ELSE holder
    /\ pc' = [pc EXCEPT ![h] = "locked"]
    /\ ev' = [ev EXCEPT ![h] = [kind |-> "checkout", n |-> 0, was |-> sub]]
    /\ UNCHANGED <<sub, disputed, events, done, row, read>>

ReadStripe(h) ==
    /\ pc[h] = "locked"
    /\ read' = [read EXCEPT ![h] = IF ReadsBack THEN sub ELSE ev[h].was]
    /\ pc' = [pc EXCEPT ![h] = "read"]
    /\ UNCHANGED <<sub, disputed, events, done, row, holder, ev>>

\* The handler is done and its lock goes with the transaction.
Finish(h) ==
    /\ pc' = [pc EXCEPT ![h] = "idle"] /\ ev' = [ev EXCEPT ![h] = NoEvent]
    /\ read' = [read EXCEPT ![h] = NoSub]
    /\ holder' = IF holder = h THEN "free" ELSE holder

\* INSERT ... ON CONFLICT DO UPDATE, the event recorded in the same transaction.
WriteSync(h) ==
    /\ pc[h] = "read" /\ ev[h].kind \in {"sync", "checkout"}
    /\ LET s == read[h] IN
       row' = IF LostSticks /\ row.lost THEN row
              ELSE [status |-> IF s.status \in {"active", "past_due"} THEN "active" ELSE "ended",
                    people |-> CASE s.status /= "past_due" -> s.people
                                 [] row.status = "none" -> IF FirstLateIsOne THEN 1 ELSE s.people
                                 [] OTHER -> IF LateMoveWaits /\ row.people < s.people
                                               THEN row.people ELSE s.people,
                    lost |-> FALSE]
    /\ done' = IF ev[h].kind = "sync" THEN done \cup {ev[h]} ELSE done
    /\ Finish(h)
    /\ UNCHANGED <<sub, disputed, events>>

\* applyDisputeClosed: the row, if there is one, then the cancellation in Stripe,
\* which makes customer.subscription.deleted. A refused call rolls the row back.
WriteDispute(h) ==
    /\ pc[h] = "read" /\ ev[h].kind = "dispute"
    /\ row' = IF row.status = "none" THEN row ELSE [row EXCEPT !.status = "ended", !.lost = TRUE]
    /\ sub' = IF CancelOnLost THEN [sub EXCEPT !.status = "canceled"] ELSE sub
    /\ done' = done \cup {ev[h]} /\ Finish(h)
    /\ UNCHANGED <<disputed, events>>

\* The request fails before its commit; Stripe sends the event again.
Fails(h) ==
    /\ CanFail /\ pc[h] = "read"
    /\ Finish(h) /\ UNCHANGED <<sub, disputed, events, done, row>>

Next ==
    \/ \E n \in {1, 2} : Checkout(n)
    \/ \E paid \in BOOLEAN : Move(paid)
    \/ RenewalLate \/ PaidLate \/ Cancelled \/ DisputeLost
    \/ \E h \in Handlers :
          (\E e \in events : Start(h, e)) \/ StartCheckout(h) \/ ReadStripe(h) \/ WriteSync(h)
          \/ WriteDispute(h) \/ Fails(h)

Spec == Init /\ [][Next]_vars

-----------------------------------------------------------------------------
\* Properties

TypeOK ==
    /\ sub.status \in Statuses /\ done \subseteq events
    /\ row.status \in {"none", "active", "ended"} /\ row.people \in {1, 2}

Settled == events /= {} /\ done = events /\ \A h \in Handlers : pc[h] = "idle"
Runs == sub.status \in {"active", "past_due"}
DisputeHandled == \E e \in done : e.kind = "dispute"

\* No order of events ends the Plus of a subscription that still runs.
RunningKeepsPlus == (row.status = "ended" /\ ~disputed) => ~Runs

\* A lost dispute that has been handled is never undone.
LostDisputeStands == DisputeHandled => row.status /= "active"

\* Once every event has been handled the row says what Stripe says.
SettledIsRight ==
    Settled => /\ (Runs /\ ~disputed) => row.status = "active"
               /\ ~Runs => row.status /= "active"
               /\ sub.status = "active" /\ ~disputed => row.people = sub.people

\* The second person has Plus only when a payment has covered two.
TwoOnlyOncePaid == (row.status = "active" /\ row.people = 2) => sub.paidFor = 2

=============================================================================
