import { css, cva } from "@repo/ui/styled-system/css";

export const picture = css({ display: "grid", gap: "2.5", minWidth: 0 });

export const bar = css({
  display: "block",
  width: "full",
  height: "12",
  borderRadius: "lg",
  overflow: "hidden",
});

export const segment = css({ fill: "currentColor" });

/** `large` is 20px bold, which 3:1 on the palest tone is enough for; `small` is for teal only. */
export const mark = cva({
  base: { fill: "surface.card", fontWeight: "bold", fontVariantNumeric: "tabular-nums" },
  variants: { size: { large: { fontSize: "xl" }, small: { fontSize: "sm" } } },
});

export const partKey = css({
  display: "flex",
  flexWrap: "wrap",
  columnGap: "3.5",
  rowGap: "1",
  margin: 0,
  textStyle: "body.sm",
  color: "text.secondary",
  fontVariantNumeric: "tabular-nums",
});

export const keyEntry = css({ display: "inline-flex", alignItems: "center", gap: "1.5" });

export const swatch = css({
  width: "2.5",
  height: "2.5",
  borderRadius: "sm",
  backgroundColor: "currentColor",
});
