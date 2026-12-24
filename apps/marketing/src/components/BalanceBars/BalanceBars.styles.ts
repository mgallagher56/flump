import { css } from "@repo/ui/styled-system/css";

export const people = css({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "grid",
  gap: "3.5",
});

export const person = css({
  display: "grid",
  gridTemplateColumns: "auto minmax(0, 1fr)",
  gap: "3",
  alignItems: "center",
  color: "text.primary",
});

export const standing = css({
  display: "flex",
  justifyContent: "space-between",
  gap: "3",
  textStyle: "body.sm",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
  "& strong": { color: "text.primary" },
});

export const track = css({ display: "block", width: "full", height: "6", overflow: "visible" });

export const balanceBar = css({ fill: "currentColor" });

export const zeroLine = css({ stroke: "chart.baseline", strokeWidth: "1.5" });
