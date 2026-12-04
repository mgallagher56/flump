import { cva } from "@repo/ui/styled-system/css";

/** The section's parts, every figure and date in tabular numbers. */
export const forecastStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    minWidth: 0,
    paddingBlockStart: "2",
    fontVariantNumeric: "tabular-nums",
  },
});

/** The plain words on how the estimate is worked out. */
export const forecastText = cva({
  base: { textStyle: "body.sm", color: "text.secondary", maxWidth: "65ch" },
});

/** The start month picker: as wide as a month name, not the whole row. */
export const forecastPicker = cva({
  base: { maxWidth: "360px", width: "100%" },
});

/** The difference figure with its working. */
export const forecastFigureRow = cva({
  base: { minWidth: 0, fontVariantNumeric: "tabular-nums" },
});

/** The drawing's box: a fixed height so recharts can measure it. */
export const forecastChartWrap = cva({
  base: {
    height: { base: "240px", md: "280px" },
    width: "100%",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});
