import { cva } from "@repo/ui/styled-system/css";

export const forTwoCard = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

/** A line with a date in it, so its figures line up. */
export const forTwoText = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    margin: 0,
    fontVariantNumeric: "tabular-nums",
  },
});
