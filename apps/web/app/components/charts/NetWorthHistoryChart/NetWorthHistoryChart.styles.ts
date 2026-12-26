import { cva } from "@repo/ui/styled-system/css";

/** The figure and its data row, 20px apart so the row reads as under the chart, not part of it. */
export const chartStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "5",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});
