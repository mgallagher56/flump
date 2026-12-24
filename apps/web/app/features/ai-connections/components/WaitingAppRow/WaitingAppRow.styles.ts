import { cva } from "@repo/ui/styled-system/css";

export const waitingText = cva({
  base: { margin: 0, textStyle: "body.sm", fontVariantNumeric: "tabular-nums" },
});
