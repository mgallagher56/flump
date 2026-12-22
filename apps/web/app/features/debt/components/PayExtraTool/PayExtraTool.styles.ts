import { css } from "@repo/ui/styled-system/css";

export const controlsStack = css({ display: "flex", flexDirection: "column", gap: "4" });

export const contentStack = css({
  display: "flex",
  flexDirection: "column",
  gap: "5",
  minWidth: 0,
});

export const mutedNote = css({
  margin: "0",
  textStyle: "body.sm",
  color: "text.muted",
  fontVariantNumeric: "tabular-nums",
});

export const noteLink = css({
  color: "primary",
  textDecoration: "underline",
  fontWeight: "medium",
  _focusVisible: { outline: "2px solid", outlineColor: "border.focusRing", outlineOffset: "2px" },
});

export const leftOverRow = css({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: "2",
  textStyle: "body.sm",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
});

/** The two choices above, the result and its chart at the full width below. */
export const toolStack = css({ display: "flex", flexDirection: "column", gap: "6", minWidth: 0 });

/** The extra payment, with the payoff order beside it from lg. */
export const controlsRow = css({
  display: "grid",
  gridTemplateColumns: { base: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" },
  columnGap: "10",
  rowGap: "5",
  alignItems: "start",
});

/** The payoff order under its own label, which holds the InfoTip that explains the chosen one. */
export const orderField = css({
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: "2",
  minWidth: 0,
});

export const orderLabelRow = css({ display: "inline-flex", alignItems: "center", gap: "1" });

export const orderLabel = css({ textStyle: "label.md", color: "text.primary" });

export const chartWrap = css({ width: "100%", height: "240px", minWidth: 0 });

export const dataCell = css({ fontVariantNumeric: "tabular-nums" });

/** Direct labels and the payoff annotation drawn inside the chart SVG. */
export const chartLabel = css({ fontSize: "xs" });
