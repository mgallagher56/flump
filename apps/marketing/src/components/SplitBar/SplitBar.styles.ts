import { css, cva } from "@repo/ui/styled-system/css";

export const picture = cva({
  base: { display: "grid", gap: "2.5", minWidth: 0 },
  variants: { grow: { true: { flex: "1 0 auto", maxHeight: "20" }, false: {} } },
});

export const bar = cva({
  base: {
    display: "block",
    width: "full",
    borderRadius: "lg",
    overflow: "hidden",
  },
  variants: {
    grow: { true: { height: "full", minHeight: "12" }, false: { height: "12" } },
    track: {
      true: { bg: "color-mix(in oklab, {colors.text.primary} 10%, transparent)" },
      false: {},
    },
  },
});

export const segment = cva({
  base: { fill: "currentColor" },
  variants: { faint: { true: { fillOpacity: "0.2" }, false: {} } },
});

/** `large` is 20px bold, which 3:1 on the palest tone is enough for; `small` is for teal only. */
export const mark = cva({
  base: { fill: "surface.card", fontWeight: "bold", fontVariantNumeric: "tabular-nums" },
  variants: {
    size: { large: { fontSize: "xl" }, small: { fontSize: "sm" } },
    faint: { true: { fill: "text.primary" }, false: {} },
  },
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
