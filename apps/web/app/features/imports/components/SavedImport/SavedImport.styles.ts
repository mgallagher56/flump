import { cva } from "@repo/ui/styled-system/css";

export const actionsRow = cva({
  base: { display: "flex", flexWrap: "wrap", gap: "8px" },
});

export const statusLine = cva({
  base: {
    margin: 0,
    textStyle: "body.md",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});
