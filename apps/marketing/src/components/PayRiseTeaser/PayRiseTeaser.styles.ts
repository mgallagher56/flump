import { cva } from "@repo/ui/styled-system/css";

export const teaserCard = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", md: "repeat(12, minmax(0, 1fr))" },
    gap: { base: "6", md: "8" },
    alignItems: "start",
  },
});

export const teaserControls = cva({
  base: {
    gridColumn: { base: "auto", md: "span 5" },
    display: "flex",
    flexDirection: "column",
    gap: "6",
  },
});

export const teaserOutcome = cva({
  base: {
    gridColumn: { base: "auto", md: "span 7" },
    display: "flex",
    flexDirection: "column",
    gap: "4",
  },
});

export const outcomeLabel = cva({
  base: { textStyle: "label.md", color: "text.secondary" },
});

export const outcomeHeadline = cva({
  base: {
    textStyle: "numeric.kpi",
    color: "text.primary",
    margin: "0",
    fontVariantNumeric: "tabular-nums",
  },
});

/** What is kept each month, under the yearly figure (owner, 20 Dec 2026). */
export const outcomeMonthly = cva({
  base: {
    textStyle: "body.md",
    color: "text.secondary",
    margin: "0",
    fontVariantNumeric: "tabular-nums",
  },
});

/** "Unverified estimate" with its info tip beside it, inside the one notice. */
export const unverifiedLabel = cva({
  base: { display: "inline-flex", alignItems: "center", gap: "1", fontWeight: "medium" },
});

export const breakdownList = cva({
  base: { display: "flex", flexDirection: "column", margin: "0" },
});

export const breakdownRow = cva({
  base: {
    display: "flex",
    justifyContent: "space-between",
    gap: "4",
    paddingY: "2",
    textStyle: "body.sm",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
  },
});

export const breakdownTerm = cva({
  base: { color: "text.secondary" },
});

export const breakdownValue = cva({
  base: {
    margin: "0",
    fontWeight: "semibold",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const taperNote = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: "0" },
});

export const teaserActions = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "3" },
});

export const taperFigure = cva({
  base: { fontVariantNumeric: "tabular-nums" },
});

/** Inside a feature page's "Try it with your own numbers" section: no band, an h3. */
export const embeddedRoot = cva({
  base: { display: "flex", flexDirection: "column", gap: "3" },
});

export const embeddedTitle = cva({
  base: { textStyle: "heading.md", color: "text.primary", margin: 0 },
});

export const embeddedSubtitle = cva({
  base: { textStyle: "body.md", color: "text.secondary", margin: 0 },
});
