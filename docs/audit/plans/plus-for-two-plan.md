# Flump Plus for two

> Decisions: made. The price and the shape are the owner's (22 December 2026). On 23 December 2026 the owner also chose that a removed person's Plus stops 14 days later, and that the website and the phone apps both sell the plan. The owner approved the draft terms wording the same day; it goes live as terms 0.7.

One person pays and a second person gets Flump Plus too. The owner's words: "The second account can be completely separate from the main account, only the payment comes from 1 account."

## What it is

- **Changing your mind after a move to two** (owner, 23 December 2026): a full refund of what was paid for the move, within 14 days.
- **Price** (owner, 22 December 2026): £7.49 a month or £64.99 a year. Two separate plans cost £9.98 a month or £89.98 a year. The single prices stay £4.99 and £44.99.
- **What the two accounts share:** the payment, and nothing else. Neither person sees the other's name, figures or use of Flump. The payer sees that the second place is taken, and since when. The second person sees that somebody else pays.
- **Not the household.** No code, table or switch of the household feature is used. Two people can have either, both or neither.
- **Switch:** the rollout flag `plusForTwo`, off by default. It never opens further than `plus`. While it is `testers`, both people must be testers.

## How it works

1. The payer buys the plan for two, or moves to it from a single plan paid through Stripe.
2. In Settings, under "Your plan", they make a link. It works once and for 7 days. A new link replaces the old one. Flump keeps only a hash of it and nothing about who it is for.
3. The second person opens the link, signs in or makes an account, and accepts. The page says what they get, that nothing else is shared, and that somebody else pays.
4. Either person can end it. The second person can leave at any time, at once.

| What happens                                       | The second person's Plus                                                        |
| -------------------------------------------------- | ------------------------------------------------------------------------------- |
| The payer cancels the plan                         | Stays on until the end of the period paid for, as the payer's does              |
| The payer moves to a plan for one                  | Stays on until the end of the period paid for (Stripe makes the change then)    |
| The payer removes them (owner, 23 December 2026)  | Stays on for 14 days. The place is free for somebody else after that            |
| A payment fails for good, is refunded or disputed  | Ends when the payer's does                                                      |
| The payer deletes their account                    | Ends at once, as the payer's plan does                                          |
| They leave                                         | Ends at once. The place is free at once                                         |

A plan gives one other person Plus at a time, but not only ever one: when somebody leaves, the payer can ask somebody else at once.

Losing Plus never deletes anything: they are on the free plan, with all they have saved.

## Data

- `entitlement_grants.people`: 1 or 2, how many people the grant covers.
- `plus_invitations`: one open link a payer (token hash, expiry).
- `plus_members`: the member, the payer, when they joined, and when it ends if they were removed. One member a payer, and one payer a member.

No grant is written for the second person. `PlanService.getEntitlement` works their Plus out from the payer's own active grant for two, so there is no second copy to fall out of step with a cancellation, refund, dispute or erasure. A membership never passes on: a member's own plan for two serves their own second person only.

`GET /me/entitlements` gains `shared` (somebody else pays). For a shared plan `source` is null, because the enum cannot gain a value within `/v1` (docs/api/versioning.md).

Retention: an expired link goes with the daily job. So does a membership that has ended, and one whose payer has moved to a plan for one. When the plan for two itself ends, the membership stays 30 days more, so a short lapse in payment does not break the pair.

## Selling it

- **Web, Stripe:** two prices with lookup keys `flump_plus_two_monthly` and `flump_plus_two_annual`. Somebody already on a single Stripe plan confirms the change on Stripe's page, after the same key terms and tick box as a new buyer. A yearly plan moves only to the yearly plan for two: a move to monthly would wait for the year to end.
- **Phones (owner, 23 December 2026: yes; built, and nothing shows until the stores have the plans):** two more products in each store with the same ids, in a RevenueCat offering named `two`. App Store rule 3.1.3(b) lets an app unlock a plan bought on the web only when the app sells it too, and 3.1.3(c) says family sales must use in-app purchase. Apple has published no answer we could find on one buyer giving a second account access; its staff point such questions to an App Review consultation. Ask there before the first store release that has this.
- Nothing is created in Stripe, RevenueCat or a store by the build. The owner's steps are in the runbooks.

## Legal pages

The wording goes in the terms version after 0.5, with the next privacy notice and cookies versions, and is signed by an independent decider. It must be released, and in force, before the switch opens. Points it needs:

- The payer is the customer. They pay, can cancel, and hold the 14 day refund right.
- The second person has their own agreement with Flump for their own account and pays nothing.
- When the second person's Plus ends (the table above), and that the payer can end it.
- The privacy notice: Flump keeps which account pays for which, for how long, and does not tell either about the other.
- The cookie that holds the link while the second person signs in.

## Pull requests

1. Backend, contract and runbooks.
2. Web and phone screens.
3. Legal pages and the pricing page, after the release that carries terms 0.5.
