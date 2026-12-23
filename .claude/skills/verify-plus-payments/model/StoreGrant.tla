------------------------------ MODULE StoreGrant ------------------------------
\* Flump Plus bought in the App Store or Google Play: one subscription (one
\* original_transaction_id, so one entitlement_grants row) and every message
\* RevenueCat sends about it, delivered in any order. RevenueCatWebhookService
\* does not read the subscription back: each message carries what it knows, and
\* the row's guards decide. Paths are from the repo root.
\*
\*   Plan   apps/backend/src/billing/revenuecat.ts, planRevenueCatEvent
\*   Write  apps/backend/src/modules/billing/revenuecat-webhook.service.ts,
\*          applyAction (activate, restore, end) and applyTransfer
\*   Read   apps/backend/src/billing/plan.service.ts, getEntitlement: Plus is an
\*          active row whose period has not ended, and the second person on a
\*          plan for two has Plus from the payer's row with people = 2
\*
\* Abstraction: each step of the store or RevenueCat takes one tick of `clock`.
\* A message holds the purchase it is about (`p`, purchased_at_ms), that
\* purchase's end (`e`, expiration_at_ms), when it was generated (`ts`,
\* event_timestamp_ms), the product's people and the owner it names. One
\* delivery is one transaction under the per-grant advisory lock, so it is one
\* step. A delivery RevenueCat repeats is stopped by billing_events
\* (DedupeEvents).

EXTENDS Naturals, FiniteSets

CONSTANTS
    MaxClock,            \* steps the store and RevenueCat take, at most
    MaxSent,             \* messages about the subscription, at most
    Changes,             \* the world: moves between a plan for one and for two
    Reversals,           \* the world: a refund can be reversed
    Transfers,           \* the world: how often the store account moves to the other Flump account
    TransferMayBeLost,   \* the world: RevenueCat gives up on a TRANSFER after its retries
    TransferMayBeFirst,  \* the world: a TRANSFER can arrive before any message that made the row
    RefundExpiryKeepsEnd,\* the world: the EXPIRATION of a refund can carry the purchase's full end
    DedupeEvents,        \* billing_events stops a repeated event id (code: TRUE)
    PeriodGuard,         \* the same product's period never moves back (code: TRUE)
    HeldPurchaseOnly,    \* an earlier purchase of the same product changes nothing (code: TRUE)
    RefundSticks,        \* a refunded purchase is not reactivated by its own messages (code: TRUE)
    ReviveByPurchase,    \* what is newer than a refund is judged by purchase, not message time (code: TRUE)
    LaterPurchaseWins,   \* any message of a later purchase replaces a refunded one (code: TRUE)
    RefundClock,         \* a refund and its reversal are ordered by when each was generated (code: TRUE)
    OwnerClock           \* the owner is the one the newest message names (code: TRUE)

Users == {"first", "second"}
Other(u) == IF u = "first" THEN "second" ELSE "first"
\* A plan for two can end sooner than the plan it replaces, and the first period
\* after a move can be cut short (Google Play carries the unused time over).
Length(n) == IF n = 1 THEN 4 ELSE 2
FirstLengths(n) == {1, Length(n)}

NoSub == [p |-> 0, e |-> 0, people |-> 1, refunded |-> FALSE, told |-> TRUE, everRefunded |-> FALSE]
NoRow == [status |-> "none", end |-> 0, reason |-> "none", p |-> 0, people |-> 1,
          user |-> "first", refundAt |-> 0, ownerAt |-> 0]

VARIABLES
    clock,      \* the time of the last step of the store or RevenueCat
    sub,        \* the store's truth: the latest purchase, its end, and whether it is refunded
    owner,      \* the Flump account the store account belongs to at RevenueCat
    moves,      \* transfers made
    sent,       \* messages RevenueCat has generated
    delivered,  \* messages the backend has answered 200 to
    lost,       \* messages RevenueCat gave up on
    row         \* the entitlement_grants row

vars == <<clock, sub, owner, moves, sent, delivered, lost, row>>
world == <<clock, sub, owner, moves, sent, lost>>

Init ==
    /\ clock = 0 /\ sub = NoSub /\ owner = "first" /\ moves = 0
    /\ sent = {} /\ delivered = {} /\ lost = {} /\ row = NoRow

Msg(kind, s, who) ==
    [kind |-> kind, p |-> s.p, e |-> s.e, people |-> s.people, user |-> who, ts |-> clock + 1]

Send(ms) == sent' = sent \cup ms
Tick == clock < MaxClock /\ clock' = clock + 1
Room == Cardinality(sent) < MaxSent

-----------------------------------------------------------------------------
\* The store and RevenueCat

\* INITIAL_PURCHASE, or RENEWAL for somebody subscribing again: Apple keeps the
\* original_transaction_id. Nothing runs: never bought, ended, or refunded.
Buy(n) ==
    /\ Room /\ Tick
    /\ sub.p = 0 \/ sub.refunded \/ clock + 1 >= sub.e
    /\ clock + 1 > sub.p
    /\ n = 1 \/ Changes
    /\ LET s == [NoSub EXCEPT !.p = clock + 1, !.e = clock + 1 + Length(n), !.people = n]
       IN sub' = s /\ Send({Msg("activate", s, owner)})
    /\ UNCHANGED <<owner, moves, delivered, lost, row>>

\* RENEWAL. The new period starts when the old one ends; Apple can charge for it
\* up to a day before, so the message can be generated before `p`.
Renew ==
    /\ Room /\ Tick
    /\ sub.p > 0 /\ ~sub.refunded
    /\ clock + 3 >= sub.e
    /\ LET s == [sub EXCEPT !.p = sub.e, !.e = sub.e + Length(sub.people),
                            !.told = TRUE, !.everRefunded = FALSE]
       IN sub' = s /\ Send({Msg("activate", s, owner)})
    /\ UNCHANGED <<owner, moves, delivered, lost, row>>

\* RENEWAL of another product: a move between a plan for one and a plan for two.
ChangeProduct ==
    /\ Changes /\ Room /\ Tick
    /\ sub.p > 0 /\ ~sub.refunded /\ clock + 1 < sub.e /\ clock + 1 > sub.p
    /\ LET n == 3 - sub.people IN
       \E length \in FirstLengths(n) :
          LET s == [NoSub EXCEPT !.p = clock + 1, !.e = clock + 1 + length, !.people = n]
          IN sub' = s /\ Send({Msg("activate", s, owner)})
    /\ UNCHANGED <<owner, moves, delivered, lost, row>>

\* CANCELLATION that is not a refund, UNCANCELLATION or BILLING_ISSUE: a message
\* that says the latest purchase runs to its end. It can follow a refund.
SaysActive ==
    /\ Room /\ Tick
    /\ sub.p > 0 /\ clock + 1 < sub.e
    /\ Send({Msg("activate", sub, owner)})
    /\ UNCHANGED <<sub, owner, moves, delivered, lost, row>>

\* SUBSCRIPTION_EXTENDED: the store gives the latest purchase more time. Not one
\* whose refund was reversed (SKILL.md, bounds).
Extend ==
    /\ Room /\ Tick
    /\ sub.p > 0 /\ ~sub.everRefunded /\ clock + 1 < sub.e
    /\ LET s == [sub EXCEPT !.e = @ + 1] IN sub' = s /\ Send({Msg("activate", s, owner)})
    /\ UNCHANGED <<owner, moves, delivered, lost, row>>

\* The store refunds the latest purchase. RevenueCat hears of it later.
StoreRefunds ==
    /\ Tick
    /\ sub.p > 0 /\ ~sub.refunded /\ clock + 1 < sub.e
    /\ sub' = [sub EXCEPT !.refunded = TRUE, !.told = FALSE, !.everRefunded = TRUE]
    /\ UNCHANGED <<owner, moves, sent, delivered, lost, row>>

\* CANCELLATION with cancel_reason CUSTOMER_SUPPORT, and the EXPIRATION that can
\* come with it, carrying the purchase's own end or the moment of the refund.
RefundMessage ==
    /\ Room /\ Tick
    /\ ~sub.told
    /\ sub' = [sub EXCEPT !.told = TRUE]
    /\ \/ Send({Msg("refund", sub, owner)})
       \/ /\ Cardinality(sent) + 1 < MaxSent
          /\ \E end \in {clock + 1} \cup (IF RefundExpiryKeepsEnd THEN {sub.e} ELSE {}) :
                Send({Msg("refund", sub, owner), [Msg("expire", sub, owner) EXCEPT !.e = end]})
    /\ UNCHANGED <<owner, moves, delivered, lost, row>>

\* The same with no delay. After an early charge the message is then older than
\* the start of the purchase it refunds.
RefundAtOnce ==
    /\ Room /\ Tick
    /\ sub.p > 0 /\ ~sub.refunded /\ clock + 1 < sub.e
    /\ sub' = [sub EXCEPT !.refunded = TRUE, !.everRefunded = TRUE]
    /\ Send({Msg("refund", sub, owner)})
    /\ UNCHANGED <<owner, moves, delivered, lost, row>>

\* The person subscribes again after the refund, and RevenueCat's message about
\* the refund is generated only after that.
BuyBeforeRefundMessage ==
    /\ Cardinality(sent) + 1 < MaxSent /\ Tick
    /\ sub.refunded /\ ~sub.told /\ clock + 1 > sub.p
    /\ LET s == [NoSub EXCEPT !.p = clock, !.e = clock + Length(1)]
       IN /\ clock > sub.p
          /\ sub' = s
          /\ Send({Msg("refund", sub, owner), Msg("activate", s, owner)})
    /\ UNCHANGED <<owner, moves, delivered, lost, row>>

\* REFUND_REVERSED: the latest purchase counts again.
Reverse ==
    /\ Room /\ Tick
    /\ Reversals /\ sub.refunded /\ sub.told /\ clock + 1 < sub.e
    /\ sub' = [sub EXCEPT !.refunded = FALSE]
    /\ Send({Msg("restore", sub, owner)})
    /\ UNCHANGED <<owner, moves, delivered, lost, row>>

\* EXPIRATION at the end of the last period.
Expire ==
    /\ Room /\ Tick
    /\ sub.p > 0 /\ ~sub.refunded /\ clock + 1 >= sub.e
    /\ Send({Msg("expire", sub, owner)})
    /\ UNCHANGED <<sub, owner, moves, delivered, lost, row>>

\* TRANSFER: the store account restored its purchases in the other Flump account.
Transfer ==
    /\ Room /\ Tick
    /\ sub.p > 0 /\ moves < Transfers
    /\ moves' = moves + 1 /\ owner' = Other(owner)
    /\ Send({Msg("transfer", NoSub, Other(owner))})
    /\ UNCHANGED <<sub, delivered, lost, row>>

GiveUp(m) ==
    /\ TransferMayBeLost /\ m.kind = "transfer" /\ m \notin delivered \cup lost
    /\ lost' = lost \cup {m}
    /\ UNCHANGED <<clock, sub, owner, moves, sent, delivered, row>>

-----------------------------------------------------------------------------
\* The backend

Insert(m) ==
    [status |-> IF m.kind \in {"activate", "restore"} THEN "active" ELSE "ended",
     end |-> IF m.kind = "refund" THEN m.ts ELSE m.e,
     reason |-> CASE m.kind = "refund" -> "refunded" [] m.kind = "expire" -> "expired" [] OTHER -> "none",
     p |-> m.p, people |-> m.people, user |-> m.user,
     refundAt |-> IF m.kind \in {"refund", "restore"} THEN m.ts ELSE 0,
     ownerAt |-> m.ts]

SameProduct(m) == m.people = row.people
Later(m) == m.p > row.p                              \* BOUGHT_LATER
Refunded == row.reason = "refunded"
PeriodNotOlder(m) ==                                 \* PERIOD_NOT_OLDER_GUARD
    \/ ~PeriodGuard
    \/ m.e > row.end
    \/ row.status = "active" /\ m.e = row.end
Held(m) == SameProduct(m) /\ (HeldPurchaseOnly => m.p >= row.p)    \* PURCHASE_HELD
NotStale(m) == IF SameProduct(m) THEN Held(m) /\ PeriodNotOlder(m) ELSE Later(m)
DecidedSince(m) == ~RefundClock \/ m.ts >= row.refundAt

Applies(m) ==
    CASE m.kind = "activate" ->
            IF ReviveByPurchase
              THEN Later(m) \/ ((~RefundSticks \/ ~Refunded) /\ Held(m) /\ PeriodNotOlder(m))
              ELSE /\ \/ ~RefundSticks \/ ~Refunded
                      \/ m.p > row.end
                      \/ ~SameProduct(m) /\ Later(m)
                   /\ NotStale(m)
      [] m.kind = "expire" ->
            \/ LaterPurchaseWins /\ Later(m)
            \/ ~Refunded /\ NotStale(m) /\ DecidedSince(m)
      [] m.kind = "refund" ->
            \/ LaterPurchaseWins /\ Later(m)
            \/ /\ RefundClock \/ ~Refunded
               /\ IF SameProduct(m) THEN m.p >= row.p ELSE Later(m)
               /\ DecidedSince(m)
      [] m.kind = "restore" ->
            IF RefundClock
              THEN Later(m) \/ (SameProduct(m) /\ m.p >= row.p /\ DecidedSince(m))
              ELSE Refunded /\ (SameProduct(m) \/ Later(m))

\* A reversal that finds its purchase not refunded only records that it was made,
\* so the refund it reversed changes nothing when it arrives.
Written(m) ==
    LET base == IF m.kind = "restore" /\ RefundClock /\ ~Refunded /\ ~Later(m)
                  THEN [row EXCEPT !.refundAt = m.ts]
                  ELSE [Insert(m) EXCEPT !.refundAt =
                          IF m.kind \in {"refund", "restore"} THEN m.ts
                          ELSE IF Later(m) THEN 0 ELSE row.refundAt]
    IN [base EXCEPT !.user = row.user, !.ownerAt = row.ownerAt]

\* The owner is written on its own, whatever the message does to the grant: a
\* message too old to change what is paid can still be the newest about whose it is.
Owned(r, m) ==
    IF OwnerClock /\ m.ts > r.ownerAt THEN [r EXCEPT !.user = m.user, !.ownerAt = m.ts] ELSE r

Deliver(m) ==
    /\ m \in sent \ lost
    /\ m \in delivered => ~DedupeEvents
    /\ m.kind = "transfer" /\ ~TransferMayBeFirst => row.status /= "none"
    /\ delivered' = delivered \cup {m}
    /\ row' =
         CASE m.kind = "transfer" ->
                IF row.status = "none" THEN row
                ELSE IF OwnerClock THEN Owned(row, m)
                ELSE IF row.user = Other(m.user) THEN [row EXCEPT !.user = m.user] ELSE row
           [] row.status = "none" -> Insert(m)
           [] OTHER ->
                IF (OwnerClock \/ row.user = m.user) /\ Applies(m) THEN Owned(Written(m), m)
                ELSE Owned(row, m)
    /\ UNCHANGED world

Next ==
    \/ \E n \in {1, 2} : Buy(n)
    \/ Renew \/ Extend \/ ChangeProduct \/ SaysActive \/ StoreRefunds \/ RefundMessage \/ RefundAtOnce
    \/ BuyBeforeRefundMessage \/ Reverse \/ Expire \/ Transfer
    \/ \E m \in sent : Deliver(m) \/ GiveUp(m)

Spec == Init /\ [][Next]_vars

-----------------------------------------------------------------------------
\* Properties

Times == 0..(3 * MaxClock + 8)
TypeOK ==
    /\ row.status \in {"none", "active", "ended"}
    /\ row.reason \in {"none", "refunded", "expired"}
    /\ row.p \in Times /\ row.end \in Times /\ row.people \in {1, 2}
    /\ row.user \in Users /\ row.refundAt \in Times /\ row.ownerAt \in Times
    /\ delivered \subseteq sent /\ lost \subseteq sent

AllHeard == sent = delivered \cup lost
Paid == sub.p > 0 /\ ~sub.refunded /\ clock < sub.e
\* What getEntitlement answers for the payer now. The second person's Plus is
\* this and row.people = 2, so they follow the payer in every rule below.
HasPlus == row.status = "active" /\ row.end > clock

\* Once a message says the latest purchase is running, and it was never
\* refunded, no older message takes Plus away, shortens it or changes the plan.
OldMessageNeverTakesPlus ==
    (Paid /\ ~sub.everRefunded
        /\ \E m \in delivered : m.kind = "activate" /\ m.p = sub.p /\ m.e = sub.e)
        => HasPlus /\ row.end = sub.e /\ row.people = sub.people

\* Once every message has arrived, in any order, a person who has paid has Plus
\* to the end of what they paid for, on the plan they paid for.
PaidHasPlus ==
    (AllHeard /\ Paid) => HasPlus /\ row.end = sub.e /\ row.people = sub.people

\* A refund that has arrived is never undone except by its own reversal or a
\* later purchase.
RefundIsNeverUndone ==
    \A m \in delivered : m.kind = "refund" =>
        \/ ~HasPlus
        \/ row.p > m.p
        \/ row.p = m.p /\ \E r \in delivered : r.kind = "restore" /\ r.p = m.p /\ r.ts > m.ts

\* The Plus is with the Flump account that the newest message heard names.
PlusIsWithNewestOwner ==
    HasPlus => \E m \in delivered :
        m.user = row.user /\ \A o \in delivered : o.ts <= m.ts

=============================================================================
