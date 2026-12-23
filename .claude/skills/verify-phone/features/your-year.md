# Your year

A person sees how their net worth changed over a calendar year, from the balances they recorded, and their years side by side.

## Sub-features

- `year-now`: the change this year so far.
- `year-past`: choose an earlier year, with its chart.
- `year-compare`: the years side by side.

## How to get to it (user POV)

- Home, then the net worth history, then Your year.

## Driving it with verify-phone

Preconditions: the baseline.

- **All three:** `V drive your-year`. `your-year-hero` reads +£7,000 (£11,000 now, less £4,000 last December). Choosing last year in `your-year-select` reads +£5,000 and draws `your-year-chart`. `your-year-bars` shows three years.

## Gotchas

- A year with fewer than three recorded months has no chart. This year has one in the baseline, so the chart is proved on last year.
