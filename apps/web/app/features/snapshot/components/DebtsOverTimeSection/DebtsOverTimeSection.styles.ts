import { cva } from "@repo/ui/styled-system/css";

/** The chart, its summary and data row: every figure and date in tabular numbers. */
export const sectionStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

/** The latest total beside its working, under the chart. */
export const totalLine = cva({
  base: {
    display: "flex",
    alignItems: "center",
    gap: "1",
    flexWrap: "wrap",
    minWidth: 0,
    textStyle: "body.sm",
  },
});

/** The total and its working trigger, kept together when the line wraps. */
export const totalFigure = cva({
  base: { display: "inline-flex", alignItems: "center", gap: "1", whiteSpace: "nowrap" },
});
