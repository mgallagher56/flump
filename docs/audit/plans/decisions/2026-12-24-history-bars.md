# Bars for invoices, business payments and income by tax year (24 December 2026)

The owner said of the chart plan: "the ideas are all good. have fable review and also look at the color choices". Its third step was bars on Self Assessment, Work log and invoices, and Business.

- **Nothing new is stored.** The bars read the invoices, payments and tax records already there.
- **Work log and invoices: paid each month**, in the Invoices section, over the list. Paid invoices only, with VAT, by the date paid, or the issue date where no paid date was kept. This is how the "Paid in" figure counts them.
- **Business: paid each month**, over the list of payments. Only the business's part of a shared payment counts, as in "paid so far".
- **Self Assessment: income by tax year**, over the records. Income outside PAYE before expenses, as the page's own figure gives it, so a rental counts at the person's share. A monthly record counts in every year it runs through, even one it is not dated in. A year whose estimate cannot be worked out has no figure.
- **When they show.** Months need two with an amount, so one payment does not draw a chart. Tax years need three. Below that, or when every bar would be the same (UX E7), the page shows nothing, not an empty chart.
- **One colour, `chart.primary`.** The bars are one amount over time, so colour names nothing.
- **This tax year says "not over", not "so far"**: a monthly record already counts to 5 April.
- **At most six bars are named** (UX C7). With more, only the first and last carry a name and an amount, which also keeps the page under its figure limit (H4).
- **No selection and no fixed readout (UX C8 exemption, fable-decider, 24 December 2026).** On web a pointer shows a bar's amount; on the phone the bars do not respond to touch. Every amount is in the "Show data" table, on condition that it stays directly under the chart on both. It sorts on web.
- **"No figure" (UX H9 exception, fable-decider, 24 December 2026).** A tax year that cannot be worked out may leave the person nothing to set.
- **`YearBars` now draws with the same parts**, so the three pages and Your year cannot drift apart. The website's own limit of four named years on a narrow screen is gone: up to six are named if they fit. Your year now names only the first and last year when the amounts do not fit, as the phone app does.
