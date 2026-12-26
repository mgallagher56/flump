# Data visualisation rules (E15)

Helpers live in `packages/ui/src/charts/` (plain TypeScript, no recharts), the palette story is `1. Foundations/Data visualisation palette`, and token values and measurements are in [`e15/tokens.md`](./e15/tokens.md).

## Rules

The same rules are exported as `CHART_RULES` from `@repo/ui`.

1. **Legend for two or more series.** Or a direct label on every series.
2. **Never colour alone.** Each series also gets a dash, a marker or a direct label. Forecast lines (`chart.projection`) are always dashed, and nothing else is (dotted on the Home cards, the balance lines and the Savings estimate, below): on a chart of months a filled dot is a month with a check-in, a carried month has none, and an open dot at the end is a last month with no check-in (this month's saved balances, not yet recorded).
3. **Gradients stay faint.** Area fills reach at most 0.15 opacity at their strongest point, and fade to transparent. Confidence bands use `chart.band`, a fill behind lines, never a line.
4. **Donut and pie: at most 5 slices.** Group the tail into "Other" with `capSeriesWithOther(items)`, which defaults to `CHART_RULES.donutMaxSlices` (the result has at most 5 slices including "Other"). The cap was 6 until the owner ruling of 2026-11-14 (UX assessment decision U6), which follows UK Government Analysis Function guidance. Only Budget's "Where your money goes" sets a donut beside a list of the same split; the marketing site's pictures of it and of `PayBar` may too ([owner, 24 Dec 2026](../audit/plans/decisions/2026-12-24-marketing-costs-ring.md)), as may its home page's "More detail" charts ([owner, 26 Dec 2026](../audit/plans/decisions/2026-12-26-home-more-detail-charts.md)), and any other needs its own owner decision. The list is its key: no legend or slice labels, each row's icon in its slice's colour, in the ring's order ([owner, 24 Dec 2026](../audit/plans/decisions/2026-12-24-budget-ring.md), which changed P10.8). Income's `PayBar` is the one split drawn as a bar with its list as the key, under the same rules ([24 Dec 2026](../audit/plans/decisions/2026-12-24-pay-history.md)); any other needs its own owner decision.
5. **Colour identifies the entity, not the outcome.** An account, asset or scenario keeps its colour wherever it appears. Good or bad is shown by text, icon and the `status.*` tokens, not by switching a bar from one series colour to another. Liabilities use amber (`chart.debt`), never red; red is reserved for errors.
6. **Unknown is "Not set".** Never plot or print `0`, `NaN` or an empty cell for a missing figure. A figure that cannot be worked out, with nothing for the person to set, says "No figure".
7. **Honour reduced motion.** `ChartFigure` draws the marks in once a visit (`useDrawOnce`), never under reduced motion or while a slider moves. Keep `isAnimationActive={false}` on every Recharts mark.
8. **Different sizes, separate panels.** Groups that differ widely in size (a home beside a cash account) are drawn as one small line panel each (`MonthPanels`), never stacked on one scale. Each has its own scale, spanning at least 5% of its largest amount (`selectPanelRange`; 25% on the Home cards) so a small move is not a cliff, and writes its latest and first amounts.
9. **Text alternative.** Give each chart a `role="img"` and `aria-label` summary, or a data table in a `CollapsibleDrawer` (K-05).

10. **Amounts that hold until they change are stepped.** Pay over time (`PayLineChart`) steps at each change and is never sloped between two. It draws from two dated changes, not three points (UX E7), as each step holds for many months. Its scale spans at least a quarter of the highest pay, and says so when it does not start at £0.

## Colour in code

```ts
import { chartColor, seriesColor } from "@repo/ui";

chartColor("wealth"); // "var(--colors-chart-wealth)"
chartColor("accentPurple"); // "var(--colors-chart-accent-purple)" (camelCase roles become kebab-case)
seriesColor(i); // series1..series8, cycling
```

`chartColor` is for SVG attributes and chart libraries that cannot take Panda style props. The variables switch with the theme, so one set of values works in light and dark. In Panda recipes, use the token names directly (`stroke: "chart.series1"`). Roles: `primary`, `wealth`, `debt`, `warning`, `accentPurple`, `accentCyan`, `accent`, `grid`, `series1`..`series8`, `other`, `projection`, `band`, `baseline`. A test checks every role against Panda's generated variable names.

Since Midnight and Mint (owner, 24 Nov 2026) `chart.primary` and `series1` are teal `#0b6b5d` in light and mint `#6fd0ba` in dark, the band is a low-alpha fill of the same colour, and `chart.accent` is the deep blue-teal in light and the soft pink in dark (at most one series, dashed and labelled). Mint is never a line on a light ground. Values: STYLE-GUIDE section 10.

### Colouring by entity

Assign a colour to an entity once (for example by its position in a stable, sorted list of accounts), and reuse it across the page, the legend and tooltips. Do not recolour on filter, hover or sort. `series1..8` are ordered so adjacent pairs stay distinguishable under colour-vision deficiency; non-adjacent warm pairs (3 and 7) can look alike, which is why markers, dashes and labels are required.

`chart.other` is "everything else in a split" (Budget's Other slice). A lone category of the person's own takes that slice under its own name. It is also equity beside what is owed (`MortgageEquityBar`).

## Axes and numbers

- `formatAxisCurrency(value)` gives compact en-GB GBP: `£1.2m`, `£800k`, `-£3.4k`, `£0`, `£1.5bn`. It rounds up across unit boundaries (`999_950` is `£1m`). It returns `""` for `NaN` or infinite input, so an axis tick renders nothing rather than a wrong figure. For a standalone value use the "Not set" rule instead.
- Axis, legend and tooltip numbers use `fontVariantNumeric: "tabular-nums"`. Tooltips and axis labels use the numeric textStyles (`numeric.sm` or `numeric.md`), not body text.
- `axisTickLabels(ticks)` labels one axis: short ("£1.25m") only when nothing is lost, else whole pounds, so close ticks never read the same.
- **On the phone** the engine's `selectChartScale` gives a line's heights and its ticks together, near the data or from £0. `ChartScale` draws the ticks left of the plot, the end figure sits beside the last point, and a drawing's height is 0.3 of its width, from 120 to 200 points.
- Gridlines use `chart.grid`, reference lines (targets, zero, prior year) use `chart.baseline`.

### Home hero trend bars (G7)

`NetWorthTrendBars` is the one component exempt from starting positive bar axes at zero (UX-GUIDELINES C6), and only when every month shown is strictly above zero:

- **Fitted positive run.** Every bar above zero uses `fittedHeight`: `30% + ((value - min) / (max - min)) * 70%`, putting the lowest bar at 30% and the highest at 100%.
- **Level understatement (R7).** One bar, or a run whose spread is smaller than `£100` or smaller than `0.5%` of the largest month (whichever is larger), renders every bar at a flat `60%` so small movements are not exaggerated. This understatement is deliberate.
- **Today's bar and last-two-bars rule.** When this month has no check-in yet, today's net worth is appended as the last bar (and "Today: £..." is appended after the hidden check-in list, G8) so the last two bars agree visually with the hero's delta line ("Same as" gives equal heights).
- **Zero-line fallback.** Whenever any bar shown is zero or below, `scale` switches to `"zero-line"`: the exemption does not apply, a zero line is drawn, and all bars sit on one uncropped scale.
- **Missed check-ins.** Up to three quiet dots stand for missed months between recorded bars, sitting on the baseline in fitted mode and on the zero line in zero-line mode.
- **Latest bar treatment.** Matching the approved prototype, every bar is a solid rounded rectangle with no cap, tick or outline. The latest bar is distinguished by rightmost chronological position, full ink against 60% opacity for earlier bars (every mark clears 3:1 over the hero surface in both themes), and the visually hidden list naming it ("the latest" or "Today").

### Home card graphs

`HomeLineGraph` draws the Cards and loans, Mortgage, Savings and Pension figures by month (owner, 24 Dec 2026). The points come from `selectHomeCardLinesFromRows` and the words from `homeLineWords`, on the website and the phone alike.

- **Line.** Up to 12 recorded months, solid, then an estimate for the next 12, dotted, in the card's area colour. The dot is now, and is open until this month's check-in is done. With no history the estimate stands alone.
- **Scale.** Cards and loans starts at £0. The others span at least 25% of their largest amount, so a rise of pennies is a level line.
- **Ends.** The first and last amounts, shortened ("£140k", "£1.2m"), sit above their months. "Now" shows only where it fits, and the first month drops out on the narrowest cards.
- **Place.** Beside the text and the link on a wide card, two fifths of its width or more. On a narrow card, between the text and the link. Cards side by side share their rows, so their graphs sit level and match in height.
- **Phone app.** Always between the text and the link, and taller on a wider card. With Hide amounts on, no graph.
- **Exempt from rule C1.** It has no `ChartFigure` title or data table: the card's figure and estimate are its caption, `role="img"` carries the same in words, and the info button states what the estimate assumes. The full charts are on each area's page.

### Balance lines on Savings, Pension, Cards and loans, and Mortgage

`AccountLineChart` (web and phone) draws the same figures as the Home card graphs at full size, from the same points (`selectAccountLines`; `selectMortgageLines` for one mortgage) with words from `accountLineWords`.

- **Line.** Recorded months are solid and the next 12 months, an estimate, are dotted, in the page's area colour. The dot is now, open until each of the line's accounts has a balance this month. It starts with the last 12 months; **All**, offered when there are more, shows every recorded month.
- **Title and estimate.** The title gives the change since the first month shown ("Up £3,200 since January", "over the past year" for 12 months). The estimate is one sentence with its amount a year from now and what it depends on. It names no monthly amount, as the page shows that above (H5). No word says whether a change is good.
- **Amounts** sit by the first point, now and the end, on the side the line leaves free. On a narrow screen a label too close to its neighbour is left out.
- **Scale.** Cards and loans starts at £0. The others fit the data over at least 25% of the largest amount, and a line under the chart says the scale does not start at zero.
- **No point selection (exempt from C8, `fable-decider`, 24 Dec 2026).** The first, current and last amounts are on the plot, nothing shows on hover, and the table has every month. If the chart gains hover, it gains selection too.
- **What it leaves out.** Cards and loans says when overdrawn current accounts, which the page counts, are not in the line.
- **Notice.** With an estimate, the page's one "Guidance, not advice" note sits under the chart, and the what-if zone below keeps only its own caveat (`ProjectionNotice` `leadOnly`).
- **Data table.** "Show data", sortable, says for each month if it was recorded, carried from the last check-in, or an estimate.

`MortgageEquityBar` stands above the Mortgage line: what is owed (`chart.series1`) and equity (`chart.other`) as one bar of the home's value, each named with its amount. A joint home or mortgage says the amounts are the person's share and the page's balance is the whole mortgage. It shows only when something is owed and the saved home value covers it, and takes the place of the equity line in the details.

### History bars by month and by tax year

`HistoryBars` (web and phone, on the shared `ValueBars`) draws a page's own records: invoices and business payments by the month they were paid (or issued, for an invoice with no paid date), and income outside PAYE by tax year. `YearBars` on Your year is the same drawing.

- **From zero, in one colour** (`chart.primary`). No month or year is graded, and no bar is highlighted.
- **Months.** From the first month with an amount to this one, three at least and twelve at most, once two hold an amount above £0 (`selectMonthBars`). An empty month stays in the run at £0. This month says "so far".
- **Tax years.** From three years with a figure (`selectTaxYearBars`). A year with none has no bar and says "no figure", never £0. This tax year says "not over", as its records can run to 5 April.
- **Amounts** are written over the bars, whole or shortened, all in one form. Where they do not all fit, only the first and last bars are named, with whole amounts. The same holds with more than six bars (UX C7).
- **Words.** The sentence gives the total and the largest month, when one stands alone. A line under a month chart says what it counts: invoices with any VAT, or the business's part of each payment. "Show data" lists every amount, months to the penny and tax years to the pound.
- **Nothing to compare, no chart** (UX E7). Bars all alike are not drawn.
- **"No figure", not "Not set".** A tax year can have none because it has no records, so there may be nothing for the person to set.
- **No selection and no fixed readout (exempt from C8).** On web a pointer shows a bar's amount; on the phone the bars do not respond to touch. Every amount is in the "Show data" table, which stays directly under the chart on both.

### The charts people put on Home

Home's "Charts" section offers twenty kinds: Pie, Line, Bar, What moved it, Own and owe, Blocks, Goal marks, Then and now, In and out, Dates ahead, Days worked and Tax steps (owner, 24 Dec 2026), then Pay split, Bills by month, Debt countdown, Retirement income, Pension path, Your home, Allowances used and Invoices by month (owner, 25 Dec 2026). `selectHomeChart` works out the figures, `homeChartWords` writes the title, sentence and table, and `packages/ui/src/charts/homeCharts` lays each one out once as a list of shapes. The web and the phone only draw that list, so a change to a chart is made there.

- **Three are free.** Pie (the budget), Blocks (what is owned) and Dates ahead show from the start, because none needs months of records. Each stays hidden until it has figures. Adding a chart or changing one is Flump Plus.
- **The title is the finding** and the smaller line names the chart, so two pies are told apart. The menu on each card holds every action, and on the phone its button opens them in a sheet.
- **Colours belong to a kind of account**, never to a rank, so savings is the same colour in every chart. Where a chart draws single accounts, the series order applies.
- **"Show data"** sits under every drawing, and "Show as" in the editor puts the table in the drawing's place.
- **A pointer or a tap reads out a row of that table**, never a figure the table lacks. On the phone the charts do not respond to touch: the table holds every amount.
- **With amounts hidden**, the phone does not draw a chart, because its shape alone tells one month from another. The card keeps its name and says why.
- **Debts** are "less owed" and "more owed", never plus and minus. A saved goal date that has passed is not pointed out.
- **Dots still mean a forecast.** In and out draws them for the months ahead, and Debt countdown, Pension path and Your home draw their whole line that way.
- **A chart belongs to its area.** One whose area is switched off or closed is not offered and not drawn (`closedHomeCharts`).
- **Allowances used says what has been used and the full amount only**, never what is left or when the year ends.
- **Pension path counts every pot in the retirement plan**, savings and investments included, and its sentence says so.
- **Three months at least** for a line, bars or Own and owe (E7). What moved it and Then and now compare two dates.
- **What a chart leaves out is said in its note**: a part the person took out, even one now at £0, and any account they do not count in net worth.
- **Outside the UK** pay bars show only the take-home pay typed in.
- **Notice.** Home shows one "Guidance, not advice" note, whichever part of the page needs it.

### The range on the Savings estimate

"Balance over time" (web `SavingsForecast`, phone `SavingsWhatIf`) leads with a range, "£43,700 to £47,100", from the rate in the field less and plus one point, never under 0% (`selectSavingsForecast`). The dotted line is the rate itself and `chart.band` is the range.

- **A stated assumption, never a likelihood.** The caption names both rates and says "It is not a best or worst case, and investments can fall in value."
- **No "About" or "~" on the ends**, each at three significant figures: a range is already a hedge.
- **No range** with no rate, a flat balance, or two ends that round alike. One "~" figure and its assumption take its place.
- **"Show data"** gives each year at all three rates, and a goal is timed at the line's own rate, which it names.

### Assumptions caption pattern

Any projected line or band gets a caption under the chart stating the assumption in sentence case: "Assumes 5% annual growth. Figures are illustrative." Put the rate in the caption in tabular numerals, and repeat it in the legend entry for the projection ("Projection (assumes 5%)").

### Example pictures on the marketing feature pages

A feature page, and the home page's "More detail when you want it", draws its example with small pictures (`apps/marketing/src/components`): `BalanceBars` (owed to the right of the line, owes to the left), `SettleRibbons` (each ribbon as thick as the payment), `SplitBar` (one amount in named parts, with an empty track where they fall short of a target and a pale part for what is not counted), `BarChart` (upright bars from £0, whole or stacked in named parts, paler for an earlier year or an estimate, with an optional target line), `AmountBars` (named amounts on one scale), `RunningTotal` (one amount stepping down to what is left), `LineChart` (one or two amounts over time on one scale, dotted or dashed for an estimate), `RingChart` (one total in named parts, its list the key), `CountChoices` (what a total counts, each with a drawing of its switch) and `MonthBlocks` (a filled block for each month covered, a dashed outline for the rest).

- **Exempt from rule C1.** They are fixed examples, not a person's figures: the card's title and Example tag stand for the `ChartFigure` title, and every amount is written beside its mark.
- **Colour.** One tone for a person all down the page (`chartTone`). Initials, names, "owes" and "is owed" say the same without it.
- **Words.** A screen reader gets each amount or payment in words; the drawing itself is hidden.
- **Figures.** Typed in one data module per page, with a test that works them out again with the engine.

## Relevance of the audit findings (K-01 to K-14)

| Finding                                               | How these rules address it                                                        |
| ----------------------------------------------------- | --------------------------------------------------------------------------------- |
| K-01 hardcoded hex series colours                     | `chartColor` and `seriesColor` replace hex; `chart.*` tokens are the only source. |
| K-02 colour-only series identity, red/green pairs     | Rules 1, 2 and 5; markers and dashes in the palette story.                        |
| K-03 colour used for outcome                          | Rule 5.                                                                           |
| K-04 static `DebtToWealthChart`                       | Out of scope here; use `chartColor` once it draws real data.                      |
| K-05 no text alternative, hover-only detail           | Rule 8.                                                                           |
| K-06 axis and grid fall back to defaults in dark mode | `chart.grid`, `chart.baseline`, `axisText` (token colour).                        |
| K-07 inconsistent axis and tooltip formats            | `formatAxisCurrency` plus numeric textStyles.                                     |
| K-08 unbounded donut categories                       | Rule 4, `capSeriesWithOther`.                                                     |
| K-09 animation left on                                | Rule 7, `ChartFigure` only.                                                       |
| K-10 mobile bars clamp small values and drop the sign | `formatAxisCurrency` keeps the sign; sizing is a mobile follow-up.                |
| K-11, K-12 chart-type fit, empty/loading/error states | Not covered by these helpers.                                                     |
| K-13 recharts bundle cost                             | The helpers are framework-free, so they add no chart library weight.              |
| K-14 teaser labelled as a real result                 | Assumptions caption pattern.                                                      |

## Measured contrast and colour-vision deficiency

Copied from [`e15/tokens.md`](./e15/tokens.md). Graphics need 3:1 (WCAG SC 1.4.11). "All 5 surfaces" is card, canvas, sunken, subtle, overlay.

| Key              | Light min (card, canvas) | Light min (all 5) | Dark min (card, canvas) | Dark min (all 5) |
| ---------------- | -----------------------: | ----------------: | ----------------------: | ---------------: |
| chart.series1    |                     5.92 |              5.43 |                    6.37 |             5.81 |
| chart.series2    |                     4.06 |              3.73 |                    8.27 |             7.53 |
| chart.series3    |                     3.43 |              3.14 |                    8.13 |             7.41 |
| chart.series4    |                     4.54 |              4.16 |                    7.60 |             6.93 |
| chart.series5    |                     5.05 |              4.62 |                    8.41 |             7.66 |
| chart.series6    |                     5.95 |              5.46 |                    6.27 |             5.71 |
| chart.series7    |                     4.88 |              4.47 |                    6.85 |             6.24 |
| chart.series8    |                     4.65 |              4.26 |                    6.26 |             5.71 |
| chart.primary    |                     5.92 |              5.43 |                    6.37 |             5.81 |
| chart.wealth     |                     4.06 |              3.73 |                    8.27 |             7.53 |
| chart.debt       |                     3.43 |              3.14 |                    8.13 |             7.41 |
| chart.warning    |                     4.88 |              4.47 |                    6.85 |             6.24 |
| chart.projection |                     5.52 |              5.06 |                    6.66 |             6.07 |
| chart.baseline   |                     3.50 |              3.21 |                    3.86 |             3.52 |

`chart.band` is a fill: its composited difference from the card is at least 1.1:1, and `chart.primary` stays at least 3:1 on it. Adjacent-series CVD (Machado full severity, CIE76 deltaE, threshold 15), minimum across adjacent pairs:

| Theme | Protanopia       | Deuteranopia     | Tritanopia       |
| ----- | ---------------- | ---------------- | ---------------- |
| Light | 39.3 (series5-6) | 17.6 (series5-6) | 28.3 (series4-5) |
| Dark  | 27.0 (series4-5) | 17.9 (series4-5) | 27.7 (series6-7) |

`chart.projection` differs from `series8` only by being dashed.
