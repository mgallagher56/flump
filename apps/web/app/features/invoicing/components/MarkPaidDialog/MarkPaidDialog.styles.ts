import { cva } from "@repo/ui/styled-system/css";

export const markPaidForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

/** The live "It will count as paid in the 2026/27 tax year." line under the field. */
export const taxYearLine = cva({
  base: {
    fontSize: "sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

/** On a phone the primary is full width above Cancel; from `sm` one row, right-aligned. */
export const markPaidActions = cva({
  base: {
    display: "flex",
    flexDirection: { base: "column-reverse", sm: "row" },
    justifyContent: "flex-end",
    gap: "3",
    "& > *": { width: { base: "100%", sm: "auto" } },
  },
});
