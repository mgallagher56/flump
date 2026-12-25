import { cva } from "@repo/ui/styled-system/css";

/** The card's parts, stacked. */
export const body = cva({
  base: { display: "flex", flexDirection: "column", gap: "5", minWidth: 0 },
});

/** Lines that belong together: a heading and its intro, a figure and its caption, the notes. */
export const group = cva({
  base: { display: "flex", flexDirection: "column", gap: "2", minWidth: 0 },
});

export const title = cva({
  base: { textStyle: "heading.md", color: "text.primary", margin: 0 },
});

export const subtitle = cva({
  base: { textStyle: "heading.sm", color: "text.primary", margin: 0 },
});

/** Quiet lines: dates and amounts sit in the text, so numerals stay tabular. */
export const text = cva({
  base: {
    display: "block",
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

/** Dates and pounds under a bill, in the list's own text style. */
export const numeric = cva({ base: { display: "block", fontVariantNumeric: "tabular-nums" } });

/** The figure's name with its "Estimate" tag, wrapping on a phone. */
export const figureLabel = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "2",
    textStyle: "label.md",
    color: "text.secondary",
  },
});

/** What the amount covers, with its hint and the result of saving it. */
export const coversGroup = cva({
  base: { display: "flex", flexDirection: "column", gap: "2", minWidth: 0 },
});

/** The account picker with Save under it, no wider than it needs to be. */
export const field = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "stretch",
    gap: "2",
    minWidth: 0,
    maxWidth: { base: "100%", md: "50%" },
  },
});

export const saveButton = cva({
  base: { alignSelf: "flex-start" },
});
