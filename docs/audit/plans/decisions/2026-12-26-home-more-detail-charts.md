# The home page's "More detail" charts (26 December 2026)

The owner, about the four pictures in "More detail when you want it" on the marketing home page: "these charts don't look great". They were shapes that stood for no figures, 64px high. The owner saw them redrawn as example charts in two layouts and chose "A: two to a row, full width" over "small charts beside the words".

What follows from it:

- **Each of the four has a real example chart**: a title, the Example tag, the drawing, and its key with the amounts. The figures are held to the app's own sums by `moreDetailExample.test.ts`.
- **The questions have a band of their own.** They no longer share one with More detail on wide screens.
- **Splits drawn beside their list.** "Yearly income from 67", "Joint savings" and the bars of "Income by tax year" are parts beside a list of the same parts, which rule 4 of [data-viz.md](../../../design/data-viz.md) leaves to an owner decision. This adds to [the area pages' charts](2026-12-24-marketing-costs-ring.md).
- **The band loads after the page** (`LateHomeMoreDetail`), so its charts stay out of the first load.
- **Two of the four carry the short "Unverified estimate" label**, as the area pages' charts with tax in them do. COPY-GUIDE 4.4 names only some sample tools for it.

The same day Marc asked for "more spacing between the sections" of the still journey. The gap was
only each stop's own padding, capped at 56px a side whatever the screen. It is now 64px to 112px a
side from 768px, and 48px to 80px on a phone. The moving journey is unchanged.

## Notes for the next change

- `latePart` has a chunk of its own in `apps/marketing/vite.config.ts`. Grouped with the feature pages' close, it made the home page load that close too, about 4 KB, and go over its script limit.
- The example figures are written out in `moreDetailExample.ts`, so the page does not carry the finance engine. The mortgage lines hold every third year and then the end.
- The home bands' height reserves were measured on the production build with reduced motion, in a window 900px high:

| Width | Journey | More detail | Questions |
| ----- | ------- | ----------- | --------- |
| 390   | 5345.0  | 2229.0      | 547.5     |
| 768   | 5783.4  | 1235.3      | 459.2     |
| 1000  | 4215.1  | 1194.9      | 462.0     |
| 1024  | 4119.1  | 1205.1      | 462.2     |
| 1280  | 4115.5  | 1306.2      | 464.3     |
| 1440  | 4115.5  | 1331.0      | 514.0     |
