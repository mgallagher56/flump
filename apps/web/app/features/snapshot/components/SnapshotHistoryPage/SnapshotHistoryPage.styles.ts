import { cva } from "@repo/ui/styled-system/css";

// Gutters and the page width come from `PageBody`, so the page matches every other page.

/** The chart, its summary and data row: every figure and date in tabular numbers. */
export const sectionStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

/** The one quiet drawer under the chart. */
export const detailsBody = cva({
  base: { minWidth: 0 },
});

/** The sections inside it, spaced as page sections are. */
export const detailsStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "page.section", minWidth: 0 },
});

/**
 * The hero's "{Month} not recorded yet" link: the hero's own ink, underlined so it reads as a link
 * without colour (never a warning colour). The focus ring is the hero ink too, so it shows on it.
 */
export const heroPromptLink = cva({
  base: {
    color: "inherit",
    textDecoration: "underline",
    textUnderlineOffset: "3px",
    borderRadius: "sm",
    _hover: { textDecorationThickness: "2px" },
    _focusVisible: {
      outline: "2px solid",
      outlineColor: "currentColor",
      outlineOffset: "2px",
    },
  },
});

/** Quiet links on a row: "Download spreadsheet" and "Add earlier months"; "See your history year by year". */
export const linksRow = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: "5",
    minHeight: "32px",
    minWidth: 0,
  },
});

/**
 * Holds the space of "Where your money is held" while its code loads, so nothing under it moves. Its
 * charts are one row on a wide screen, and one under another on a phone, three at most.
 */
export const holdingsPlaceholder = cva({
  base: { height: { base: "940px", md: "450px" } },
  variants: {
    charts: { 1: { height: { base: "540px" } }, 2: { height: { base: "740px" } }, 3: {} },
  },
  defaultVariants: { charts: 3 },
});
