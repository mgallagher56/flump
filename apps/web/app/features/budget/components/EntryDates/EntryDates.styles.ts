import { cva } from "@repo/ui/styled-system/css";

/** The dates in words with their button beside them, on a line of its own under the row. */
export const entryDates = cva({
  base: {
    order: { base: 7, md: 0, _besideMenu: 7 },
    flex: { base: "1 1 100%", md: "none", _besideMenu: "1 1 100%" },
    gridColumn: { md: "1 / -1" },
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: "3",
    rowGap: "1",
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const paymentDayField = cva({ base: { width: "fit-content", maxWidth: "100%" } });
