import { cva } from "@repo/ui/styled-system/css";

export const planCard = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

/** The plan's name and its date on the left, its one button on the right. */
export const planRow = cva({
  base: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "4",
  },
});

export const planName = cva({
  base: { textStyle: "label.md", color: "text.primary", margin: 0 },
});

/** "Paid until 16 January 2027" or "No end date": a date, so its figures line up. */
export const planStatus = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

export const planHint = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

export const adminPlusDivider = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
    paddingTop: "4",
  },
});
