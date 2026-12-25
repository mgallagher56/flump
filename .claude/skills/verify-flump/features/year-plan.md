# Year plan

The Year plan page shows the saved budget as twelve months, with yearly and one-off bills in the month they land, where the year could end, and the year's money in and out by group. The person picks the month the year starts.

## Sub-features

- `yp-months` twelve months of money in, going out, saved and left over.
- `yp-start` the start month is saved on the profile and is still chosen after a reload.
- `yp-bills` yearly bills land in their month, or spread over the year.
- `yp-ending` what would be set aside, marked as an estimate, and what would be left over, apart.
- `yp-try` "Things you could try", last on the page while `Plan a change` is on. See `plan-a-change.md`.
- `yp-in-out` money in and out for the same twelve months, by group.

## How to get to it (user POV)

- In the menu open `Budget`, then `Year plan`.
- Open `/app/year-plan`.

## Driving it with verify-flump

Preconditions:

- Start the run with `V up --admin`, then switch on both areas from the Rollout page: `Year plan` and `Money in and out`. Shipped journey: `V drive year-plan <run-id>`, with the homeowner persona.

- **Open it.** The h1 is `Year plan` and the months grid has twelve columns at 1280 wide.
- **Check a month.** For the homeowner persona every month has £135 left over, as on Budget. Open one to see its entries.
- **Add a yearly bill.** With `Yearly and one-off bills` open, give a bill a month on Budget. Its month then goes out by the whole bill, and every month by the same share once the spread view is picked. The shipped journey does not cover this yet.
- **Change the start.** Pick `January`. After the save and a reload it is still picked, and the first column is January.
- **Add the year up.** In `Money in and out`, money in less going out less saved is what is left over.

## Gotchas

- The servers keep the list of open areas for up to 30 seconds, so the page can be missing just after its switch goes on.
- Wait for the `PATCH` of the profile before a reload.
- Below `lg` the twelve columns become a row a month.
