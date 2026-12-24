import { cva } from "@repo/ui/styled-system/css";

export const historyBars = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

/** Holds the chart's place while its code loads: the title, its sentence and the drawing. */
export const historyBarsPlaceholder = cva({
  base: { minHeight: { base: "300px", md: "380px" }, width: "100%" },
});

/** The height the bars are drawn at. */
export const barsFrame = cva({
  base: { height: { base: "200px", md: "280px" }, minWidth: 0 },
});
