import { cva } from "@repo/ui/styled-system/css";

export const historyViewStack = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "page.section",
    minWidth: 0,
    fontVariantNumeric: "tabular-nums",
  },
});

export const historyNote = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});
