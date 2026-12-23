import { cva } from "../../../styled-system/css";

/**
 * Direction A: a single row from `sm` upwards. At phone width 2 cards sit side by side, 3 sit as
 * two columns with the third full width under them, and 4 sit 2x2, so three cards never stack
 * into a screen-tall column (phone audit P20).
 * The same from 768px to 895px beside the web app's open side menu, where the page is narrower than
 * a 640px window's.
 * `columns` defaults to 3 (E16 P1.5) and is capped at 4 by type. Passing more children than `columns` wraps onto a second
 * row rather than throwing, but top-level KPI strips should stay at four or fewer.
 *
 * Each `KpiCard` takes three of the strip's rows as a subgrid (label, value, foot), so when one
 * card's label wraps onto two lines the figures beside it still share one line (P21).
 */
/**
 * Two equal columns that fall to one when a column would be under 7rem. rem follows the text
 * size, so at default text this is always two halves (a 320px phone leaves about 15rem), while at
 * 200% text on a phone the cards stack, so a figure such as "£10,950" never runs out of its card
 * (phone sweep 4). Never more than two: each column is at least half the row less the gap.
 */
const TWO_UP = "repeat(auto-fit, minmax(max(7rem, calc(50% - token(spacing.2.5))), 1fr))";

export const kpiStripGrid = cva({
  base: {
    display: "grid",
    // Rows 16px apart like the cards elsewhere: stacked on a phone, the compact 10px read as
    // cramped (owner, 10 Dec 2026). Side by side on a phone the cards keep 10px between them: each
    // card is already as narrow as a seven-figure amount allows (Phone Long Values), and 16px
    // would push "-£1,234,567" out of its card. From `sm` there is room for 16px.
    rowGap: "4",
    columnGap: { base: "2.5", sm: "4" },
    width: "100%",
    // Every card is as tall as the row, so a card without a caption leaves no ragged bottom.
    alignItems: "stretch",
    "& > [data-kpi-card]": {
      // The corners and padding of every other card (owner, 22 Dec 2026), so the strip sets no
      // compact density. On a phone the padding stays 14px, for the same seven-figure amounts,
      // and the label, figure and foot sit 10px apart at every width.
      p: { base: "3.5", sm: "density.cardPad" },
      rowGap: "2.5",
      display: "grid",
      gridRow: "span 3",
      gridTemplateRows: "subgrid",
      // One full-width column: the card's `justifyContent: flex-start` would otherwise keep its
      // implicit column at its content's width, and the value box (a size container) adds none.
      gridTemplateColumns: "minmax(0, 1fr)",
      alignContent: "start",
    },
    "& [data-kpi-foot]": { rowGap: "2.5" },
  },
  variants: {
    columns: {
      1: { gridTemplateColumns: "minmax(0, 1fr)" },
      // Two-up: from `lg` the cards keep the width of a 3-card strip and leave the last third
      // empty, so 2 figures never stretch across a wide page (E16 round 3).
      // Two cards: equal halves of the full content width at every size, so the strip's edges
      // line up with the hero (STYLE-GUIDE, KPI strip; round 4). Never capped to a narrower grid.
      2: {
        gridTemplateColumns: TWO_UP,
      },
      3: {
        gridTemplateColumns: {
          base: TWO_UP,
          sm: "repeat(3, minmax(0, 1fr))",
          _besideMenuNarrow: TWO_UP,
        },
        "& > :nth-child(3):last-child": {
          gridColumn: { base: "1 / -1", sm: "auto", _besideMenuNarrow: "1 / -1" },
        },
        // The full-width third card shows the same figure size as the two above it (P22). Those
        // step to md when their content box is 7rem or less; the third card is then two cards
        // plus the gap wide. On a phone each card has 14px padding and a 1px
        // border, so its content box is 2 x 7rem + 2 x 15px + the 10px phone gap = 16.5rem.
        "& > :nth-child(3):last-child [data-kpi-value]": {
          "@media screen and (max-width: 39.99em)": {
            "@container (max-width: 16.5rem)": { fontSize: "md" },
          },
        },
      },
      4: {
        gridTemplateColumns: {
          base: TWO_UP,
          sm: "repeat(4, minmax(0, 1fr))",
          _besideMenuNarrow: TWO_UP,
        },
        // Four across a tablet leave no room for the full padding beside "£12,345.67".
        "& > [data-kpi-card]": { p: { base: "3.5", sm: "3.5", lg: "density.cardPad" } },
      },
    },
  },
  defaultVariants: {
    columns: 3,
  },
});
