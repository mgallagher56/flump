import { cva } from "@repo/ui/styled-system/css";

/** The year picker: as wide as "2026 so far", not the whole row. */
export const yearPicker = cva({
  base: { width: "100%", maxWidth: "240px" },
});

/** A chart with its data row: every figure and date in tabular numbers. */
export const chartStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

export const accountsBody = cva({ base: { minWidth: 0 } });

/** The line shown in place of the month charts when a year has too few recorded months. */
export const fewMonthsNote = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});
