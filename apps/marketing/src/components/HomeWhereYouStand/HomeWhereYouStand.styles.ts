import { css } from "@repo/ui/styled-system/css";

/** The fields across the top, the three figures under them, then the note and the link. */
export const demoCard = css({
  display: "flex",
  flexDirection: "column",
  gap: { base: "6", md: "8" },
});

/** The two groups stacked, then from 60rem side by side: three fields beside two. */
export const demoControls = css({
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: "6",
  "@media (min-width: 60rem)": { gridTemplateColumns: "minmax(0, 3fr) minmax(0, 2fr)" },
});

/** A group's fields, as many to a line as fit, and from 60rem one column each. */
export const fieldGroup = css({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(12rem, 1fr))",
  alignItems: "start",
  columnGap: "4",
  rowGap: "4",
  margin: 0,
  padding: 0,
  border: "none",
  minWidth: 0,
  "@media (min-width: 60rem)": { gridTemplateColumns: "repeat(auto-fit, minmax(0, 1fr))" },
});

export const fieldGroupLegend = css({
  textStyle: "label.md",
  fontWeight: "semibold",
  color: "text.secondary",
  padding: 0,
  mb: "3",
});

export const demoOutcome = css({ display: "flex", flexDirection: "column", gap: "4" });

export const outcomeTitle = css({ textStyle: "heading.sm", color: "text.primary", margin: 0 });

/** The three figures: stacked on phones, side by side from 48rem. */
export const outcomeList = css({
  display: "grid",
  gridTemplateColumns: { base: "minmax(0, 1fr)", md: "repeat(3, minmax(0, 1fr))" },
  gap: "3",
  margin: 0,
});

/** One figure on its own sheet: its name, the figure, what it means. */
export const outcomeRow = css({
  display: "flex",
  flexDirection: "column",
  gap: "1",
  padding: "4",
  borderRadius: "card",
  borderWidth: "1px",
  borderStyle: "solid",
  // Set back from the card, with an edge at 3:1 or more in both themes so each sheet reads.
  borderColor: "border.strong",
  backgroundColor: "surface.sunken",
});

export const outcomeTerm = css({ textStyle: "label.md", color: "text.secondary" });

/** Neutral text for every figure (MK6): a negative figure is stated, never coloured. */
export const outcomeValue = css({
  margin: 0,
  textStyle: "numeric.lg",
  fontWeight: "semibold",
  color: "text.primary",
  fontVariantNumeric: "tabular-nums",
});

export const outcomeDescription = css({ margin: 0, textStyle: "body.sm", color: "text.secondary" });

export const demoNote = css({
  textStyle: "body.sm",
  color: "text.secondary",
  margin: 0,
  maxWidth: "2xl",
});

export const demoActions = css({ display: "flex", flexWrap: "wrap", gap: "3" });
