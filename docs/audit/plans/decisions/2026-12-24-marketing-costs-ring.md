# Splits drawn beside their list on the marketing site's area pages (24 December 2026)

Rule 4 of [data-viz.md](../../../design/data-viz.md) asks for an owner decision for any ring or bar beside a list of the same split, other than [Budget's ring](2026-12-24-budget-ring.md) and [Income's `PayBar`](2026-12-24-pay-history.md). The owner asked for "more charts in the marketing site like we did with the web app and mobile app", saw both pictures below beside their lists in a mock-up of a new chart for each area, and answered: "this page is looking great!"

- **"Costs in a month" on `/features/budget`** pictures the app's ring, so it keeps the app's groups and order and its limit of 5 slices. The mock-up had Expenses second; it now follows the app.
- **"Where a month's pay goes" on `/features/pay`** pictures the app's pay bar, in the app's order. Income Tax is green there, as on the self-employed page, because the app's `chart.series4` is kept for orbs on the marketing site.
- **The list is the only key**, always in view, with each name and amount in words. The ring and the bar are hidden from screen readers.
- **They never move or respond**: the figures are fixed examples, held to the example household by `areaChartsExample.test.ts`.
