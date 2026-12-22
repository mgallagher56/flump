# Runbook: Flump Plus for two

> **DRAFT, agent-drafted, unreviewed.** Owner checklist. Nothing here has been made in Stripe, RevenueCat or a store. The design is in `docs/audit/plans/plus-for-two-plan.md`.

One person pays for two accounts: £7.49 a month or £64.99 a year (owner, 22 December 2026). The rollout flag `plusForTwo` is off until every step below is done.

## 1. Stripe, in the sandbox first

1. **Prices.** On the Flump Plus product, add two recurring prices in pounds, tax included:

   | Lookup key               | Price  | Every |
   | ------------------------ | ------ | ----- |
   | `flump_plus_two_monthly` | £7.49  | month |
   | `flump_plus_two_annual`  | £64.99 | year  |

2. **A second customer portal configuration**, a copy of the first with one change: customers can switch plans, among the four Flump Plus prices.
   - When a change costs more: charge the difference at once.
   - When it costs less, or moves to a shorter period: make the change at the end of the period paid for. The second person keeps Plus until then.
   - Set its id as `STRIPE_PORTAL_FOR_TWO_CONFIG_ID` on the backend.

   The first configuration must not offer the two new prices. The backend uses it for everyone the plan for two is not open to.

3. **Check.** Buy the single plan with a test card, move to the plan for two under "Your plan", and check that `entitlement_grants.people` is 2. Move back, and check that it stays 2 until the period ends. Then check three harder cases before going live:
   - From the monthly plan for two to the annual plan for one (£7.49 to £44.99). The second person must keep Plus until the month ends. If Stripe makes this change at once, leave that move out of the configuration.
   - A move to the plan for two with a card that declines (Stripe's test card `4000 0000 0000 0341`). `people` must stay 1 until the payment goes through.
   - A payment that fails for good. In Stripe's subscription settings, the last step after failed retries must be to cancel the subscription, not to leave it past due.

   - What the key terms on the Plus page promise (`PLUS_MOVE_TO_TWO_KEY_TERMS`). A move that keeps the month or the year keeps the payment date and charges the difference at once. A move from monthly to yearly starts a year today and charges £64.99 less the unused part of the month. Stripe's page shows the amount before the person confirms. If any of these is not so, the wording must be signed again.

**A refund after a move.** The key terms give 14 days from the move to change your mind, with a full refund of what was paid for it (owner, 23 December 2026). Nothing does it by itself: refund the move's invoice in Stripe, then switch the subscription back to the plan for one at once, without a new charge.

Live prices and the live configuration: the same, only when the owner says so.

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
