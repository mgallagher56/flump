import { css, cva } from "@repo/ui/styled-system/css";

export const card = css({
  p: "clamp(18px, 2.2vw, 30px)",
  display: "flex",
  flexDirection: "column",
  gap: "4",
  minWidth: 0,
  color: "text.primary",
});

export const head = css({
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  gap: "3",
});

export const titleText = css({ textStyle: "heading.sm", fontVariantNumeric: "tabular-nums" });

export const subText = css({
  textStyle: "body.sm",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
});

/** `fill`: the content spreads over the height a taller neighbour gives the card. */
export const body = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
  variants: { fill: { true: { flex: "1", justifyContent: "space-evenly" }, false: {} } },
});
