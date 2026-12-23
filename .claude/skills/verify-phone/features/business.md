# Business

Somebody who runs a business keeps a list of what it pays for, sees the cost of a year, and records payments they made with their own money until the business pays them back.

## Sub-features

- `business-start`: name the business.
- `business-cost`: add a regular cost and see the year's total.
- `business-payment`: record a payment you made yourself.
- `business-repay`: mark what you are owed as paid back.

## How to get to it (user POV)

- More, then Business, once it is on in "Add or remove features".

## Driving it with verify-phone

Preconditions: the baseline.

- **All four:** `V drive business`. Alex starts "Alex Studio" from `business-start` and adds "Design software" at £15.00 a month, so `business-year` reads £180.00. A £42.50 train paid by "Me" shows in `business-owed-total`. After `business-repay` that row is gone, and `business-after-repayment.json` has the payment with a `repaidOn` date.

## Gotchas

- `business-add-cost` is on the page while the sheet before it is still sliding away.
- On one iPhone run of three on 23 December 2026 the filled-in cost form came back empty before Save. It has not been seen again, and leaving the app and coming back does not cause it. Keep the evidence if you see it.
