import { cva } from "@repo/ui/styled-system/css";

/** The drawing's box: the net worth chart's height, so the page's charts line up. */
export const barsWrap = cva({
  base: {
    height: { base: "240px", md: "320px" },
    width: "100%",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

/** A series name beside its segment of the last bar (UX C3 direct label). */
export const endLabel = cva({
  base: { fontSize: "xs", fontWeight: "medium" },
});

/** A share beside its amount in the data table: quieter than the amount, still AA on the card. */
export const shareText = cva({
  base: { color: "text.secondary", fontVariantNumeric: "tabular-nums" },
});
