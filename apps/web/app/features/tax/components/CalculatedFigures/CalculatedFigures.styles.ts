import { cva } from "@repo/ui/styled-system/css";

export const list = cva({
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "grid",
    gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
    gap: "4",
    // Each card fills its grid cell, so two side by side end level.
    "& > li": { display: "grid" },
  },
});

/**
 * The card's 4px top edge in its area's colour, as the Home cards have (WidgetCard): the
 * mortgage's teal, savings' sage. Chart series colours, at least 3:1 on the card in both themes.
 * Decoration beside the seal and the account's name, never the only sign of which area it is.
 */
export const card = cva({
  base: { borderTopWidth: "4px", borderTopStyle: "solid", height: "100%" },
  variants: {
    area: {
      mortgage: { borderTopColor: "chart.series1" },
      savings: { borderTopColor: "chart.series2" },
    },
  },
});

/** The card's stack: seal and account, the label and figure, what it rests on, the action. */
export const body = cva({
  base: { display: "flex", flexDirection: "column", gap: "5", minWidth: 0, height: "100%" },
});

/** The area's seal beside the account's name. */
export const header = cva({
  base: { display: "flex", alignItems: "center", gap: "3", minWidth: 0 },
});

export const accountName = cva({
  base: { textStyle: "heading.sm", color: "text.primary", margin: 0, minWidth: 0 },
});

/** The heading: the label over the figure (hierarchy audit's figure card, 9 Dec 2026). */
export const title = cva({
  base: { display: "flex", flexDirection: "column", gap: "1", margin: 0 },
});

export const figureLabel = cva({
  base: { textStyle: "label.md", color: "text.muted", fontVariantNumeric: "tabular-nums" },
});

export const figure = cva({
  base: {
    textStyle: "numeric.kpi",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
    overflowWrap: "anywhere",
  },
});

/** "(your share)" after a joint account's figure. */
export const share = cva({
  base: { textStyle: "body.md", color: "text.secondary", whiteSpace: "nowrap" },
});

/** What the estimate rests on and its limits, set off from the figure by a rule. */
export const lines = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    paddingTop: "4",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
  },
});

export const line = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

/** The action sits at the card's foot, so two cards side by side end level. */
export const actions = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    gap: "2",
    justifyContent: "flex-start",
    marginTop: "auto",
  },
});
