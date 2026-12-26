# Flump web app verification map

This directory is the maintained source for verifying the user-facing behaviour of the Flump web app (`apps/web`). Read this index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- A live run started with `V up` (`V` is `.claude/skills/verify-flump/scripts/verify-flump`, run from the repo root).
- `V doctor` exits 0, including `ok build matches the checkout`.
- The run's user holds the `homeowner` persona: net worth £231,400 (£427,000 owned, £195,600 owed), accounts `Current account` £3,400, `Easy access savings`, `Cash ISA`, `Workplace pension`, `Home` £310,000, `Residential mortgage` £186,000, `Credit card`, `Car loan`, six past months of balances and no check-in for the current month.
- Never drive an instance this skill did not start, and never a deployed environment.

## Driving conventions

- Start each recipe from the baseline. After a journey that changes saved data, `V seed homeowner` restores it (one reset; 10 an hour).
- Prefer roles and accessible names, then the app's own data attributes. Never coordinates.
- Wait for hydration before clicking: use `open(page, path)` or `hydrated(page)` from `scripts/lib.ts`.
- Treat quoted names, paths and commands as literal.
- One `step` per user action, so each action has its own screenshot and ARIA snapshot.
- Write ad hoc journeys in your scratchpad, importing `scripts/lib.ts` by absolute path, and run them with `V drive <path>`.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final screen.
- UI proof is the step screenshots and ARIA snapshots under `~/.flump-verify/evidence/<run-id>/journeys/`.
- A change to saved data needs a second, read-only view: a reload, an `api()` read-back, or the page that depends on it.
- Report the feature ID and entry point with each proof, plus the evidence folder.
- Report an unreachable path with the attempted step and the unmet precondition. Do not report a skipped entry point as verified through a different one.
- A pass with entries in `problems.jsonl` (console errors, HTTP 5xx) is reported with those entries.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behaviour. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behaviour.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with verify-flump` starts with `Preconditions:` and uses labelled bullets that pair each user action with the exact handle or command and the observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands and observable proof.

## Features

- [Sign in and the dashboard](./sign-in-dashboard.md) covers sign-in, the net worth headline and sign-out. Shipped journey: `dashboard`.
- [Accounts](./accounts.md) covers adding an account and seeing it in the list, the read-back and the dashboard. It also covers closing accounts and reopening them from the list. Shipped journeys: `accounts-add` and `accounts-close`, and `accounts-through-ai` for a name and a closing proposed by an AI app. `links-through-ai` covers a linked budget line, a named goal and new pay proposed by one, and `plan-choices-through-ai` a Breathing room target and tax pot (needs `V up --admin`).
- [Budget](./budget.md) covers adding a spending entry in place the "Left over" figure, and yearly and one-off bills. Shipped journeys: `budget-add-entry`, `budget-yearly-bills`.
- [Monthly check-in](./monthly-check-in.md) covers recording this month's balances from the dashboard card and seeing them in history. Shipped journeys: `monthly-check-in`, and `check-in-through-ai` for a check-in proposed by an AI app.
- [Setup for a new user](./setup.md) covers the first-run setup flow from an empty user to the dashboard. Shipped journey: `setup-new-user`.
- [Mortgage estimates](./mortgage-estimates.md) covers the borrowing estimate and stamp duty taken off the deposit. Shipped journey: `mortgage-estimates`.
- [Take-home pay](./take-home-pay.md) covers the take-home figure, its breakdown and a pay rise what-if. Shipped journey: `take-home-pay`.
- [Student loan calculator](./student-loan-tool.md) covers a Plan 5 repayment above and below the threshold. Shipped journey: `student-loan-plan5`.
- [Retirement plan](./retirement.md) covers income before and after tax and the lump sum what-if. Shipped journey: `retirement`.
- [Pension for self-employed people](./pension.md) covers payments into the person's own pots, a what-if in pounds and the top-up. Needs the `selfemployed` persona. Shipped journey: `pension-self-employed`.
- [Self Assessment](./self-assessment.md) covers the year's bill, adding an expense and a payment into the person's own pension. Shipped journeys: `self-assessment` and `self-assessment-pension`.
- [Work log and invoicing](./invoicing.md) covers logging work, a draft invoice, issuing it and marking it paid. Shipped journey: `invoicing`.
- [Terms acceptance](./terms-acceptance.md) covers agreeing to the terms before setup, an existing user asked on their next visit, and a changed privacy notice. Shipped journeys: `terms-new-user`, `terms-existing-user`, `terms-version-change`.
- [Group expenses](./group-expenses.md) covers a group's costs, who owes what, a payment, putting a cost back and the share link. Needs `V up --admin`. Shipped journey: `group-expenses`.
- [Business and receipts](./business.md) covers a business's regular costs, a payment with its receipt and what is owed back. Needs `V up --admin`. Shipped journeys: `business`, and `business-through-ai` for a cost and payment proposed by an AI app.
- [Imports](./imports.md) covers reviewing, saving, undoing and discarding an import. Needs the `everything` persona. Shipped journeys: `imports` and `imports-discard`.
- [Your year](./your-year.md) covers the year's change, its sum by account and choosing what shows. Needs `V up --admin`. Shipped journey: `your-year`.
- [Which advert brought somebody](./adverts.md) covers the question on the website, saving the name at sign-up, removing it and the owner's counts. Needs `V up --no-seed --admin`. Shipped journey: `adverts`.
- [App colours](./app-colours.md) covers choosing the colour of the app with Flump Plus, the Plus tag, both themes and what the free plan sees. Needs `V up --admin`. Shipped journey: `app-colours`.
- [Clear view](./clear-view.md) covers choosing the plain page of figures, its totals, Home giving way to it and switching back. Needs `V up --admin`. Shipped journey: `clear-view`.
- [Year plan](./year-plan.md) covers twelve months of the budget, the saved start month and money in and out. Needs `V up --admin`. Shipped journey: `year-plan`.
- [Plan a change](./plan-a-change.md) covers saved what-if plans, the free limit of one, and using a change in the budget. Needs `V up --admin`. Shipped journey: `plan-a-change`.
- [Flump Plus](./plus.md) covers choosing a plan, agreeing to its terms and an account with Plus. Needs `V up --admin`. Shipped journey: `plus`.
- [Main pages at phone width](./phone-pass.md) covers each main page at 375 wide: no sideways scroll, the bottom bar and the h1. Shipped journey: `phone-pass`.
