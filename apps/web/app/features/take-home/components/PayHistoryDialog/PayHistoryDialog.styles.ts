import { cva } from "@repo/ui/styled-system/css";

export const payForm = cva({ base: { display: "flex", flexDirection: "column", gap: "4" } });

export const payFormNote = cva({
  base: {
    margin: "0",
    textStyle: "body.md",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});
