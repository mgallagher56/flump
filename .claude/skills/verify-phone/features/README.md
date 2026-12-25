# Flump phone app verification map

The maintained source for verifying what people can do in the phone app (`apps/mobile`) against a real backend. Read this index first, then use the matching feature file as the recipe.

## Baseline preconditions

- A live run started with `V up ios` or `V up android` (`V` is `.claude/skills/verify-phone/scripts/verify-phone`, run from the repo root).
- `V doctor` exits 0.
- Alex has a current account of £2,000, savings of £12,000 and a car loan of £3,000, so a net worth of £11,000, and the homeowner persona's budget. Sam has none.

## Driving conventions

- Each `V drive` starts again from the baseline. `--keep` carries on from the data as it stands.
- Run each journey on both platforms before saying it works on the phone.
- Treat quoted names, test ids and commands as literal.

## Proof and skip reporting

- Report the feature ID, the device and the evidence folder with each proof.
- Saved data needs a read-back as well as the screen.
- Report a path you could not reach with the step tried and what was missing. Never report it as verified through a different one.

## Feature entry contract

Each file has an H1, one paragraph on what a person sees, then exactly four H2 sections: `Sub-features`, `How to get to it (user POV)`, `Driving it with verify-phone` and `Gotchas`. Keep implementation details out.

## Features

- [Group expenses](./group-expenses.md): splitting costs, settling up and shared links. Journeys: `split-costs`, `split-link-signed-out`, `split-link-join`.
- [Business](./business.md): what a business pays for, and what it owes its owner. Journey: `business`.
- [Your year](./your-year.md): net worth over a calendar year. Journey: `your-year`.
- [Household](./household.md): who shares a household, and leaving it. Journey: `household`.
- [Change your email](./change-email.md): moving sign-in to a new address. Journey: `change-email`.

## Not covered here

Everything else in the app is driven only by the flows in `apps/mobile/e2e/flows`, against made-up answers. Not covered by either: opening a real `https` link into the app, push notifications, Face ID, widgets, store purchases and linking a bank.
