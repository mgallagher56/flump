import { cva } from "@repo/ui/styled-system/css";

export const goalList = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", md: "repeat(2, minmax(0, 1fr))" },
    gap: "3",
    margin: 0,
    padding: 0,
    listStyle: "none",
  },
});

export const goalsSummary = cva({
  base: {
    margin: 0,
    textStyle: "body.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const statusLine = cva({
  base: {
    display: "block",
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
  },
});
