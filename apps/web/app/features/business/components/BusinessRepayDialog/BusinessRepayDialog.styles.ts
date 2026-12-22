import { cva } from "@repo/ui/styled-system/css";

export const repayForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "4" },
});

export const owedLine = cva({
  base: {
    textStyle: "label.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
    margin: 0,
  },
});
