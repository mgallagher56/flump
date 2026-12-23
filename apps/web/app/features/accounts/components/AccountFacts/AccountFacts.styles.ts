import { cva } from "@repo/ui/styled-system/css";

/** The details side by side, as many to a line as fit; one under the other on a phone. */
export const factList = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", sm: "repeat(auto-fit, minmax(160px, 1fr))" },
    gap: "16px",
    margin: 0,
    minWidth: 0,
  },
});

/** A name over its value; side by side on a phone. */
export const fact = cva({
  base: {
    display: "flex",
    flexDirection: { base: "row", sm: "column" },
    justifyContent: "space-between",
    gap: "4px 12px",
    minWidth: 0,
  },
});

export const factLabel = cva({ base: { textStyle: "body.sm", color: "text.secondary" } });

export const factValue = cva({
  base: {
    margin: 0,
    textStyle: "body.md",
    fontWeight: "semibold",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
    textAlign: { base: "right", sm: "left" },
    minWidth: 0,
  },
});
