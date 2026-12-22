import { css } from "@repo/ui/styled-system/css";

/** The two groups stacked, then from 60rem side by side: two fields beside three. */
export const demoControls = css({
  display: "grid",
  gridTemplateColumns: "minmax(0, 1fr)",
  gap: "6",
  "@media (min-width: 60rem)": { gridTemplateColumns: "minmax(0, 2fr) minmax(0, 3fr)" },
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
  // In dark a step lighter than the band, as every other card is (design review, 22 Dec 2026).
  _dark: { backgroundColor: "surface.overlay" },
  _systemDark: { backgroundColor: "surface.overlay" },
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

/** The "Unverified estimate" label with its info tip, in the notice's lead. */
export const unverifiedLabel = css({
  display: "inline-flex",
  alignItems: "center",
  gap: "1",
  fontWeight: "medium",
});
