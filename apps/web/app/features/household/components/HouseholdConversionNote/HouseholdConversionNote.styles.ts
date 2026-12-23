import { cva } from "@repo/ui/styled-system/css";

export const conversionNote = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    margin: 0,
  },
});
