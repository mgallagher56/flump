import { css } from "@repo/ui/styled-system/css";

/** Controls and results sit on the scenario zone surface, as the page's other tools. */
export const controlPanel = css({
  display: "flex",
  flexDirection: "column",
  gap: "4",
  minWidth: "0",
});

export const results = css({
  display: "flex",
  flexDirection: "column",
  gap: "4",
  minWidth: "0",
});

/** Two cards of one size, side by side where both fit, else one under the other. */
export const sides = css({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 17rem), 1fr))",
  gap: "4",
});

/** Both sides look the same: no tint, accent or order that favours one (advice policy R1). */
export const side = css({
  display: "flex",
  flexDirection: "column",
  gap: "3",
  minWidth: "0",
  backgroundColor: "surface.card",
  borderWidth: "1px",
  borderStyle: "solid",
  borderColor: "border",
  borderRadius: "card",
  boxShadow: "card",
  color: "text.primary",
  px: "5",
  py: "4",
});

export const sideTitle = css({ m: "0", textStyle: "label.md", fontWeight: "semibold" });

export const total = css({ m: "0", display: "flex", flexDirection: "column" });

export const totalLabel = css({ textStyle: "body.sm", color: "text.secondary" });

export const totalFigure = css({
  textStyle: "numeric.result",
  fontVariantNumeric: "tabular-nums",
  overflowWrap: "anywhere",
});

export const rowFigure = css({ fontVariantNumeric: "tabular-nums" });

export const lines = css({
  m: "0",
  p: "0",
  listStyle: "none",
  display: "flex",
  flexDirection: "column",
  gap: "2",
  textStyle: "body.sm",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
});

export const note = css({
  m: "0",
  textStyle: "body.sm",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
});
