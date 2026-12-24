import { cva } from "@repo/ui/styled-system/css";

export const statusLine = cva({
  base: {
    margin: 0,
    textStyle: "body.md",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const stepButtons = cva({
  base: { display: "flex", flexDirection: { base: "column-reverse", lg: "row" }, gap: "8px" },
});
