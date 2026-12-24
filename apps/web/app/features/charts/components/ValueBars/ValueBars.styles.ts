import { cva } from "@repo/ui/styled-system/css";

/** The drawing fills the frame its owner gives it, which sets the height recharts measures. */
export const barsWrap = cva({
  base: {
    height: "100%",
    width: "100%",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

/** A bar's amount (SVG text takes a class for its type size). */
export const barValue = cva({ base: { fontSize: "sm", fontWeight: "semibold" } });
