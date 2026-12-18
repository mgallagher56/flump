import { cva } from "@repo/ui/styled-system/css";

/** A quiet line under the hero; figures line up as numbers. */
export const payDayLine = cva({
  base: {
    textStyle: "body.md",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    margin: 0,
  },
});
