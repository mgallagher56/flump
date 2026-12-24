# Business

Somebody who runs a business keeps a list of what it pays for, sees the cost of a year, and records payments they made with their own money until the business pays them back.

## Sub-features

- `business-start`: name the business.
- `business-cost`: add a regular cost and see the year's total.
- `business-payment`: record a payment you made yourself.
- `business-repay`: mark what you are owed as paid back.
- `space-switch`: go between Personal and the business.

## How to get to it (user POV)

- Before it has a name: More, then Business, once it is on in "Add or remove features".
- After: the switch at the top left of every tab. The business has its own tabs: Home, Costs, Payments and More.

## Driving it with verify-phone

Preconditions: the baseline.

- **All five:** `V drive business`. Alex starts "Alex Studio" from `business-start` and adds "Design software" at £15.00 a month, so `business-year` reads £180.00. A £42.50 train paid by "Me" shows in `business-owed-total`. After `business-repay` that row is gone, and `business-after-repayment.json` has the payment with a `repaidOn` date. Then `space-switch-personal` brings Alex's own tabs back.

## Gotchas

- `business-add-cost` is on Costs and `business-add-payment` on Payments, not on Home. The add button has both everywhere in the business. They are on the page while the sheet before it is still sliding away.
- On one iPhone run of three on 23 December 2026 the filled-in cost form came back empty before Save. It has not been seen again, and leaving the app and coming back does not cause it. Keep the evidence if you see it.
- From 150% text the switch leaves the bar for a row of its own over the page's title, with the name in full, and scrolls away with it. Its sheet pins only Close, so both choices show at the largest iPhone text.
