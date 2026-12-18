import { cva } from "@repo/ui/styled-system/css";

/**
 * The figure and its data row, 20px apart so "Show data" and the links read as under the chart, not part of it. Every figure and month in the
 * summary, label and table lines up (tabular-nums).
 */
export const chartStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "5",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});
