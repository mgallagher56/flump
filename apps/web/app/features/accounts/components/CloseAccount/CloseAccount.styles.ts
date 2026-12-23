import { cva } from "@repo/ui/styled-system/css";

/** One button on the text edge, never stretched across the page. */
export const closeRoot = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    alignItems: "flex-start",
    gap: "3",
    minWidth: 0,
  },
});

export const closedText = cva({
  base: {
    margin: 0,
    maxWidth: "65ch",
    color: "text.secondary",
    textStyle: "body.md",
    fontVariantNumeric: "tabular-nums",
  },
});
