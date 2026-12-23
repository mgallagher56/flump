# Your year

The Your year page looks back over one year: the change in net worth, a line by month, where money was held, debts, and each account's part in the change. The person chooses which parts show.

## Sub-features

- `yr-change` the headline change over the year.
- `yr-accounts` each account's effect adds up to the headline.
- `yr-choose` a part that is hidden stays hidden, and can be shown again.

## How to get to it (user POV)

- On `/app/accounts/history` choose `See your history year by year`.
- Open `/app/accounts/your-year`.

## Driving it with verify-flump

Preconditions:

- Start the run with `V up --admin`, then switch the area on: `openArea(j, "Your year", "/app/accounts/your-year")` from `scripts/lib.ts` does it from the Rollout page (`/app/features`) and waits for the page to open. Any persona works, because each has six past months of balances. Shipped journey: `V drive your-year <run-id>`.

- **Open it.** From `/app/accounts/history` follow the link. The h1 is `Your year` and `getByTestId("hero-figure")` says `Net worth change in` the year, with the figure.
- **Add it up.** Choose `Show each account`. In `#snapshot-change-accounts`, the last column is each account's effect on net worth. The sum equals the headline.
- **Hide a part.** Choose `Choose what shows here`, untick checkbox `Net worth by month` in the dialog, then `Done`. That region goes, and is still gone after a reload.
- **Show it again.** Tick it again. The region is back.

## Gotchas

- The six months count back from today, so early in a year most of them fall in the year before.
- A debt that falls counts as a rise in net worth. Add up the effect column, not the difference between the two balances.
- Headline text holds the change twice, once for screen readers. Read the first amount only.
