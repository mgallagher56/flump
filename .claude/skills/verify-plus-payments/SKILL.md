---
name: verify-plus-payments
description: Model-check Flump Plus payment messages from Stripe, Apple and Google (through RevenueCat) arriving late, twice or out of order with TLA+. Use when a change touches StripeWebhookService, RevenueCatWebhookService, planRevenueCatEvent, the guards on an entitlement_grants write, or how the plan for two follows its payer, or when asked whether a paying person can lose Plus or an old message can undo a refund or a lost dispute.
---

# Verify Flump Plus payments

Two TLA+ models of how a payment message changes `entitlement_grants`, checked with TLC over every order of messages. They tell you whether a change to a webhook, or to a guard on its write, can take Plus from somebody who has paid, bring it back after a refund or a lost dispute, or leave it with the wrong account.

- **Store** (`model/StoreGrant.tla`): one App Store or Google Play subscription. RevenueCat's messages carry what they know and nothing is read back, so the guards on the write decide everything.
- **Stripe** (`model/StripeGrant.tla`): one Stripe subscription. An event gives only the subscription's id, and the state is read back from Stripe under a lock.

- **Property:** once a message says a purchase is running, no older message takes Plus away; once every message has arrived, in any order, a person who has paid has Plus to the end of what they paid for and on the plan they paid for; a refund is undone only by its own reversal or a later purchase; a lost dispute is never undone; Plus is with the account the newest message names.
- **Flump Plus for two:** the second person's Plus is never stored. `PlanService.getEntitlement` reads it from the payer's active row with `people` = 2, so the rules above, which hold `people` as well as the status and the end, cover both people.
- **Harm if it breaks:** somebody pays and has no Plus, for up to a year on an annual plan, or somebody has Plus they were refunded for.

## Does my change touch it?

Run the check if your diff touches code in the coverage record below, adds a column to `entitlement_grants` that a webhook reads or writes, acts on a RevenueCat or Stripe event type that is ignored today, or adds another writer of `entitlement_grants`. If none applies, you do not need to run it.

## Run

The toolchain is the same as `verify-account-erasure`'s: Java Temurin 25 and the TLA+ tools 1.7.4, dev-only and installed per user by mise. If that skill's setup is done, nothing more is needed. Otherwise:

```bash
brew install mise
```

```bash
mise install java@temurin-25 'http:tla2tools[url=https://github.com/tlaplus/tlaplus/releases/download/v1.7.4/tla2tools.jar,checksum=sha256:936a262061c914694dfd669a543be24573c45d5aa0ff20a8b96b23d01e050e88]@1.7.4'
```

Then run the check from the repo root. It takes about a minute, and `check.sh` pins the same versions and checksum:

```bash
sh .claude/skills/verify-plus-payments/check.sh
```

Each line says `ok` or `FAIL`. The script exits 0 only when every config gives its expected result:

| Config (`model/`)                      | What it checks                                                                                       | Expected                            |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------- |
| `store-current.cfg`                    | The code as it is, one Flump account: purchases, renewals, moves, refunds and reversals in any order | pass                                |
| `store-transfer.cfg`                   | The code as it is, with the purchases restored in another Flump account                              | pass                                |
| `store-transfer-lost.cfg`              | The code as it is, moved twice, and RevenueCat may give up on a TRANSFER                             | pass                                |
| `store-repeated.cfg`                   | The code without billing_events: a repeated message changes nothing by itself                        | pass                                |
| `known-transfer-first.cfg`             | A TRANSFER that arrives before any message that made the row (K1, accepted)                          | `PlusIsWithNewestOwner` violated    |
| `known-refund-expiry-full-end.cfg`     | An EXPIRATION sent with a refund that carries the full end, before its reversal (K2, accepted)       | `PaidHasPlus` violated              |
| `broken-revive-by-message-time.cfg`    | What is newer than a refund judged by when its message was made (S1, fixed)                          | `OldMessageNeverTakesPlus` violated |
| `broken-refund-of-early-charge.cfg`    | The same, for a renewal charged before its period starts (S2, fixed)                                 | `RefundIsNeverUndone` violated      |
| `broken-second-refund-ignored.cfg`     | A refunded row ignores the refund of a later purchase (S3, fixed)                                    | `RefundIsNeverUndone` violated      |
| `broken-reversal-before-refund.cfg`    | A refund and its reversal with no order between them (S4, fixed)                                     | `PaidHasPlus` violated              |
| `broken-old-reversal.cfg`              | The same, for a reversal that arrives after a second refund (S4, fixed)                              | `RefundIsNeverUndone` violated      |
| `broken-owner-by-transfer-only.cfg`    | Only a TRANSFER moves a grant (S5, fixed)                                                            | `PaidHasPlus` violated              |
| `broken-owner-transfer-lost.cfg`       | The same, when RevenueCat gives up on the TRANSFER (S5, fixed)                                       | `PlusIsWithNewestOwner` violated    |
| `broken-earlier-same-product.cfg`      | An earlier purchase of the product held counts when it ends later (S6, fixed)                        | `OldMessageNeverTakesPlus` violated |
| `broken-period-goes-back.cfg`          | No check that the period does not move back                                                          | `OldMessageNeverTakesPlus` violated |
| `broken-refund-does-not-stick.cfg`     | A refunded purchase reactivated by its own messages                                                  | `RefundIsNeverUndone` violated      |
| `stripe-current.cfg`                   | The code as it is, two deliveries at once                                                            | pass                                |
| `broken-stripe-no-lock.cfg`            | No lock on the subscription                                                                          | `SettledIsRight` violated           |
| `broken-stripe-trusts-event.cfg`       | The state taken from the event, not read back from Stripe                                            | `SettledIsRight` violated           |
| `broken-stripe-lost-not-cancelled.cfg` | A lost dispute that neither cancels the subscription nor marks the row for good                      | `LostDisputeStands` violated        |
| `broken-stripe-late-move.cfg`          | A move to two people counts while its payment is late                                                | `TwoOnlyOncePaid` violated          |
| `broken-stripe-first-late.cfg`         | The same, when it is the first event heard (P1, fixed)                                               | `TwoOnlyOncePaid` violated          |

The `broken-` configs show that the rules can fail. If any of them passes, the model can no longer see the bug it guards against, so fix the model. `known-` configs keep an accepted finding visible: if one starts to pass, the finding is gone, so record that. Pass config names to run only those, for example `check.sh store-current broken-old-reversal`.

The same orders run against the real service and Postgres in `apps/backend/src/modules/billing/revenuecat-webhook.order.integration.spec.ts`: each finding below is a scenario there, delivered in every order with each message sent twice. Run it too (it needs `TEST_DATABASE_URL`). A model can be too regular: the spec found S6, which the model missed until its periods could differ in length.

## Real bug or modelling error?

When a result changes, open the actions in the counterexample and compare each one with the code or the store's behaviour that its comment names.

- **Real bug:** the store can send those messages, and the code gives that row. Add the order to the integration spec first and see it fail. Then fix the code at its cause and never the rule.
- **Modelling error:** a message the store cannot send, or a guard written differently from the SQL. Fix the model so it matches, then run again.

## Intended changes

If your change alters behaviour the model describes, update the matching action and its comment in the same PR, run the check again, and update the table above if an expected result changes.

## Coverage record

Sync commit: the commit on `main` titled `fix(billing): an old store message never undoes a newer one`. Find it with:

```bash
sync=$(git log -1 --format=%H --fixed-strings --grep="fix(billing): an old store message never undoes a newer one")
```

Name the sync commit by its title, not its hash, and pick one that is already on `main`: a PR is squashed as it merges, so neither the hashes nor the commit titles on its branch reach `main`. At that commit, the models were confirmed to describe this code:

| Model action                                               | Code                                                                                                                                                                                                             |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Messages (`Msg`, `Buy` to `Transfer`)                      | `apps/backend/src/billing/revenuecat.ts`, `planRevenueCatEvent`: `activate`, `restore`, `end` (refunded or expired) and `transfer`                                                                               |
| `Deliver`, `DedupeEvents`                                  | `apps/backend/src/modules/billing/revenuecat-webhook.service.ts`, `handleWebhook` (`billing_events`, one transaction) and the advisory lock in `applyAction`                                                     |
| `Insert`, `Applies`, `Written`                             | the same file, `writeGrant`; `Later` is `LATER_PURCHASE`, `Held` is `PURCHASE_HELD`, `PeriodNotOlder` is `PERIOD_NOT_OLDER`, `DecidedSince` is `NOT_BEFORE_REFUND_DECISION`, and `Applies` is `APPLIES`          |
| `Owned`                                                    | the same file, `nameOwner` and the `UPDATE` in `applyTransfer`                                                                                                                                                   |
| `Start`, `ReadStripe`, `WriteSync`                         | `apps/backend/src/modules/billing/stripe-webhook.service.ts`, `handleWebhook` and `applyTarget` (`sync_subscription`); the status is `mapStripeSubscriptionStatus` in `apps/backend/src/billing/entitlements.ts` |
| `StartCheckout`                                            | the same file, `syncSubscription`, called by `createCheckoutSession` in `apps/backend/src/modules/billing/billing.service.ts` when it finds a running or overdue subscription and no Plus                        |
| `WriteDispute`                                             | the same file, `applyDisputeClosed`                                                                                                                                                                              |
| `HasPlus`                                                  | `apps/backend/src/billing/plan.service.ts`, `getEntitlement`, and `computeEntitlement`                                                                                                                           |
| `Checkout`, `Move`, `RenewalLate`, `PaidLate` and the like | Stripe, not code                                                                                                                                                                                                 |

Check whether the verification needs another look with `git log --oneline "$sync"..HEAD -- apps/backend/src/billing apps/backend/src/modules/billing`. Move the sync commit forward only after you have read those changes and confirmed that the models still describe the code at the new commit, even if the check passes.

## Bounds and assumptions

- One subscription, so one row, and two Flump accounts. Plus is any row that is active and not over, so a refund in one store never ends Plus paid for in another. Only a `TRANSFER` touches more than one row (K3).
- Store: up to 7 steps of the store and 5 messages. On 23 December 2026 the same rules also held for 8 steps and 6 messages with one transfer, a run of about two minutes.
- Every message arrives in the end, except a `TRANSFER` in `store-transfer-lost`. RevenueCat stops after five retries (about 80 minutes), and a purchase or refund message it gives up on is lost to Flump until the next one, or until it is sent again from RevenueCat's dashboard. No order of messages can put that right.
- Every message has `purchased_at_ms` and `event_timestamp_ms`, as RevenueCat documents. The fallbacks for one without them are covered by the webhook's own tests, not here.
- A refund and its reversal are of the latest purchase. A reversal of an earlier purchase when a later one was refunded too changes nothing.
- An extension does not follow a reversed refund. If one did, and arrived between the two, the extra days would be lost.
- An erased or unknown account is not modelled: see `verify-account-erasure`. A message that names one never gives Plus or makes a row; a refund or an expiry still ends the row, whoever has it. The integration spec covers this.
- When purchases move to another Flump account, the second person on a plan for two stays with the account that invited them, and so loses Plus.
- Stripe: two deliveries at once and four events. Refunds are not modelled: `charge.refunded` is ignored on purpose, and the subscription's own events say when Plus ends. `current_period_end` is read and written with the status.

## Findings

RevenueCat's guards judged "newer than the refund" by when a message was made, and kept no order for a refund against its reversal or for one owner against the next. S1 to S6 come from that. All were found before Flump Plus was sold.

**S1 (fixed): subscribing again after a refund gave no Plus.** `broken-revive-by-message-time.cfg`. Somebody is refunded and subscribes again. RevenueCat makes its message about the refund only after that. The refund arrives, then the purchase. The purchase was made before the refund's message, so it was taken for a message about the refunded one, and the person had no Plus until the next renewal. This needs no message to be out of order.

**S2 (fixed): a refunded renewal came back.** `broken-refund-of-early-charge.cfg`. Apple can charge for a renewal up to a day before its period starts, so `purchased_at_ms` is later than the refund's message. When the refund arrived first, the renewal's own late message looked newer and turned Plus back on.

**S3 (fixed): a second refund was ignored.** `broken-second-refund-ignored.cfg`. A purchase is refunded, the person buys again and is refunded again. The second refund arrived before the second purchase and was dropped, since the row was already refunded. The purchase then turned Plus on.

**S4 (fixed): a refund and its reversal in the wrong order.** `broken-reversal-before-refund.cfg` and `broken-old-reversal.cfg`. A reversal that arrived first was dropped, and the refund then ended Plus for good. A late reversal of a first refund undid a second. `refund_decided_at` now holds when the last of them was made.

**S5 (fixed): payments made after a move to another account were dropped.** `broken-owner-by-transfer-only.cfg` and `broken-owner-transfer-lost.cfg`. Purchases are restored in another Flump account, and a renewal that names it arrives before the `TRANSFER`. The renewal was dropped because the row belonged to the old account, so Plus ended with the old period. If RevenueCat gave up on the `TRANSFER`, every later payment was dropped. The newest message now names the owner (`attributed_at`), apart from what it does to the grant.

**S6 (fixed): an earlier purchase of the same plan won over the one held.** `broken-earlier-same-product.cfg`. Somebody moves from one plan to another and back, and the first period after a move is short. A late message of the first purchase, which ends later, replaced the plan now held.

**P1 (fixed): a second person had Plus before two were paid for.** `broken-stripe-first-late.cfg`. A Stripe subscription moves to the plan for two with its payment late, and that is the first event Flump handles. The new row counted two people. It now counts one until the payment is made.

**K1 (accepted): a `TRANSFER` that arrives before any purchase message.** `known-transfer-first.cfg`. There is no row to move, and the purchase's own message, made earlier, names the old account. The Plus stays there until the next message about the purchase, which can be a year away on an annual plan. It needs the purchase's first message to be delayed past a restore in another account. The person can put it right by restoring again, or Flump by sending the transfer again from RevenueCat's dashboard.

**K2 (accepted): an expiry sent with a refund, carrying the purchase's full end.** `known-refund-expiry-full-end.cfg`. If that expiry and the refund's reversal both arrive before the refund, the person has no Plus until the next message. RevenueCat does not document which end such an expiry carries, and a reversal follows its refund by days, not minutes.

**K3 (accepted): two transfers in the wrong order, between three accounts or with two subscriptions.** Not in the model, which has two accounts and one subscription. A `TRANSFER` names accounts and not a purchase, so the code moves every grant of the store that the old account holds. If A to B and then B to C arrive in reverse, the grant ends with B. If B passes one subscription to C and then receives another from A, and those arrive in reverse, the first stays with B. The next message about the purchase names its owner and puts it right.
