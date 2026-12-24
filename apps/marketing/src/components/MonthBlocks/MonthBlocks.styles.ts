import { css, cva } from "@repo/ui/styled-system/css";

export const figure = css({
  textStyle: "heading.lg",
  fontVariantNumeric: "tabular-nums",
  margin: 0,
  mb: "2.5",
});

export const blocks = css({ display: "flex", gap: "1.5" });

/** Filled or outlined, so the two differ without colour. */
export const block = cva({
  base: { flex: "1", minWidth: 0, height: "16", borderRadius: "lg" },
  variants: {
    covered: {
      true: { bg: "chart.series1" },
      false: { borderWidth: "1.5px", borderStyle: "dashed", borderColor: "chart.baseline" },
    },
  },
});
