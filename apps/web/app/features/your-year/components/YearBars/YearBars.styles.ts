import { cva } from "@repo/ui/styled-system/css";

/** The drawing's box: a fixed height so recharts can measure it, every figure in tabular numbers. */
export const barsWrap = cva({
  base: {
    height: { base: "200px", md: "280px" },
    width: "100%",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

/** A bar's amount (SVG text takes a class for its type size). */
export const barValue = cva({ base: { fontSize: "sm", fontWeight: "semibold" } });
