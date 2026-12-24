import { css } from "@repo/ui/styled-system/css";

/**
 * Names, ribbons, names: the ribbons take the room left between the two sides. The row is held to
 * the height, or the ribbons' square viewBox makes it as tall as they are wide.
 */
export const flow = css({
  display: "grid",
  gridTemplateColumns: "5.5rem minmax(0, 1fr) 6.5rem",
  gridTemplateRows: "minmax(0, 1fr)",
  height: "9.5rem",
});

export const plot = css({
  display: "block",
  width: "full",
  height: "full",
  overflow: "visible",
});

export const ribbon = css({ fill: "currentColor" });

export const endName = css({ fill: "text.primary", fontSize: "md", fontWeight: "bold" });

export const endAmount = css({
  fill: "text.secondary",
  fontSize: "sm",
  fontVariantNumeric: "tabular-nums",
});
