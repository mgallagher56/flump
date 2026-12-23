# Runbook: Flump Plus for two

> **DRAFT, agent-drafted, unreviewed.** Owner checklist. Made and checked in Stripe's test mode only (section 1, "What was checked"). Nothing here has been made in live Stripe, RevenueCat or a store. The design is in `docs/audit/plans/plus-for-two-plan.md`.

One person pays for two accounts: £7.49 a month or £64.99 a year (owner, 22 December 2026). The rollout flag `plusForTwo` is off until every step below is done.

## 1. Stripe, in the sandbox first

1. **Prices.** Make a product of its own, Flump Plus for two, with two recurring prices in pounds, tax included. Do not add them to the Flump Plus product: Stripe refuses a portal configuration that offers two prices with the same period on one product.

   | Lookup key               | Price  | Every |
   | ------------------------ | ------ | ----- |
   | `flump_plus_two_monthly` | £7.49  | month |
   | `flump_plus_two_annual`  | £64.99 | year  |

   Stripe shows a product's description to the buyer, so it may name only what Plus has today, as the Plus page lists it. Flump has no bank connections, so never name syncing. The Flump Plus product says "Connect an AI assistant to Flump, with no limits on invoices or tax receipts." The product for two says "Flump Plus for you and one other person, each on their own account." and then the same sentence.

2. **A second customer portal configuration**, a copy of the first with one change: customers can switch plans, among the four prices on the two products.
   - When a change costs more: charge the difference at once.
   - When it costs less, or moves to a shorter period: make the change at the end of the period paid for. The second person keeps Plus until then.
   - Set its id as `STRIPE_PORTAL_FOR_TWO_CONFIG_ID` on the backend.

   The first configuration must not offer the two new prices. The backend uses it for everyone the plan for two is not open to.

3. **Failed payments.** In Stripe's subscription settings, the last step after failed retries must be to cancel the subscription, not to leave it past due.

4. **A coupon for refunds,** 100% off, once. The refund of a move from monthly to yearly needs it (below).

5. **Check on every deployed backend,** staging included, before anybody can buy: Stripe's page for the webhook endpoint must show events answered with 200. If they are refused, somebody can pay and never get Plus.

**What was checked in test mode (23 December 2026).** All of these did what the key terms on the Plus page promise (`PLUS_FOR_TWO_KEY_TERMS`, `PLUS_MOVE_TO_TWO_KEY_TERMS`). If Stripe or the configuration changes so that one no longer holds, the wording must be signed again.

- A new plan for two charges £7.49 or £64.99, and the second person joins by the link and has Plus.
- A move that keeps the month or the year keeps the payment date and charges the difference at once. A move from monthly to yearly starts a year that day and charges £64.99 less the unused part of the month. Stripe's page shows the amount first.
- A move back to the plan for one, monthly for two to yearly for one included, waits for the end of the period. `entitlement_grants.people` stays 2 until then.
- A move with a card that declines (`4000 0000 0000 0341`) leaves `people` at 1 until a payment goes through.
- A renewal that fails for good is cancelled by Stripe on day 14, and Plus ends for both.

### Refunds

The key terms give 14 days to change your mind, with a full refund (owner, 23 December 2026). Nothing does it by itself. A refund alone never ends or changes a plan, so always do both steps.

| What they bought               | Refund in full     | Then, at once                                                                                     |
| ------------------------------ | ------------------ | ------------------------------------------------------------------------------------------------- |
| A new plan, for one or for two | its first invoice  | cancel the subscription immediately, without a credit for unused time                             |
| A move, monthly to monthly     | the move's invoice | switch the price back to `flump_plus_monthly`, with proration off                                 |
| A move, yearly to yearly       | the move's invoice | switch the price back to `flump_plus_annual`, with proration off                                  |
| A move from monthly to yearly  | the move's invoice | switch the price back to `flump_plus_monthly`, with proration off **and the coupon**, in one step |

Without the coupon, the last one takes a new £4.99 that day, which the key terms do not allow: changing the length of the period starts a new one, and Stripe charges for it. With it, the invoice is £0.00, their month starts again that day free of charge, and £4.99 is next due a month later. Never use a Stripe trial for this: the backend treats a subscription on trial as ended, so the payer would lose Plus.

The switch with the coupon was checked as one API change, which this command makes. The Dashboard's own editor has not been tried, so try it on a test subscription first:

```bash
stripe subscriptions update <sub_...> \
  -d "items[0][id]=<si_...>" \
  -d "items[0][price]=<price id of flump_plus_monthly>" \
  -d "proration_behavior=none" \
  -d "discounts[0][coupon]=<coupon id>"
```

Afterwards, check that no new charge was made, the subscription is `active` and `people` is 1.

The live product, prices, configuration and coupon: the same, only when the owner says so.

## 2. App Store and Google Play

Make these in both stores, with exactly these ids:

| Product id               | Kind                                | Price  |
| ------------------------ | ----------------------------------- | ------ |
| `flump_plus_two_monthly` | auto-renewing subscription, 1 month | £7.49  |
| `flump_plus_two_annual`  | auto-renewing subscription, 1 year  | £64.99 |

On the App Store, put them in the same subscription group as the single plans, one level above, so that moving up happens at once and moving down at the next renewal. Leave Apple's Family Sharing off for all four: Flump gives the second person Plus itself.

In RevenueCat, attach them to the `plus` entitlement and make a second offering, `two`, with the monthly and annual packages. Leave `default` current.

Before phones sell it, capture RevenueCat's sandbox events for each move between the four plans on Google Play, where a change can make a new purchase. Check that the old plan for two ends when it should. Moves down use Google's deferred replacement.

Before the first store release with this plan, ask Apple in an App Review consultation whether one buyer may give a second account access. We found no published answer.

## 3. Before the flag opens

- The terms, privacy notice and cookies page that describe the plan are released and in force.
- The terms give the refund after a move (above).
- `plus` is on for the same people: `plusForTwo` never opens further than `plus`. While `plusForTwo` is `testers`, both people must be testers, and signed in before they open a link.

Turning the flag off again stops new plans, links and joins. Nobody who has Plus loses it, and removing, leaving and cancelling a link still work.
