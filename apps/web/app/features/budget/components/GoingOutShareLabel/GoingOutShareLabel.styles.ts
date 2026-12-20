import { cva } from "@repo/ui/styled-system/css";

/** Quiet beside the amount: secondary ink, small, tabular so the column lines up. */
export const goingOutShareLabel = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    minWidth: "4ch",
    textAlign: "right",
    whiteSpace: "nowrap",
  },
});

/** An entry's share then its amount, on one line, as on the category rows above it. */
export const goingOutShareWithAmount = cva({
  base: { display: "inline-flex", alignItems: "baseline", gap: "2.5" },
});
