import { cva } from "@repo/ui/styled-system/css";

export const oneOffForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "5" },
});

export const oneOffPreviewText = cva({
  base: {
    margin: "0",
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});
