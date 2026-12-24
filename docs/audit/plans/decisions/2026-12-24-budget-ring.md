# A ring on Budget's "Where your money goes" (24 December 2026)

The owner asked for more charts across the app, "e.g. pie charts in budget to show where money is being spent". On the pictures of the first set, this one among them: "the ideas are all good. have fable review and also look at the color choices".

This changes two rules: UX-GUIDELINES C2 and rule 4 of [data-viz.md](../../../design/data-viz.md), which allowed no donut where a list already shows the split.

- **A ring may sit with a list when the list is its only key.** No legend and no labels on the slices: each row's icon takes its slice's colour, in the ring's order. The limit of 5 slices stays.
- **The list stands in for the summary and data table** that rules C1 and A10 ask of every chart: it is always in view and gives each slice's name, amount and share in words. So the slices are for touch and mouse only, hidden from screen readers, and a slice too thin to touch loses nothing.
- **One order, never by size:** housing, debt, bills, expenses, then Other. A category keeps its place and its colour as amounts change, and each slice stands apart from its neighbours for people with colour blindness. The list and the editor were ranked by amount before; both now follow this order, with the person's own categories largest first and savings last.
- **The person's own categories share one slice, Other**, named under its row, which opens to list them. With only one of them, the row and the slice carry its own name.
- **Savings have no slice**, as they are not part of going out. The row says so in place of the "Saved" heading of 21 December 2026.
- **A chosen slice is thicker** and its name, amount and share show in the middle. The others are never dimmed. Nothing says a slice is large or small.
- **No ring** while going out is unknown, or with fewer than two slices.
- **`chart.other`** is a new slate for "everything else in a split". Fable's dark value, `#66707c`, was under 3:1 on an icon's stamp, so it is `#7c8cae`, which passes there and stays apart from both neighbours.
