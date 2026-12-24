import { cva } from "@repo/ui/styled-system/css";

/** A month and its year side by side. */
export const monthAndYear = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 3fr) minmax(0, 2fr)",
    gap: "3",
    fontVariantNumeric: "tabular-nums",
  },
});
