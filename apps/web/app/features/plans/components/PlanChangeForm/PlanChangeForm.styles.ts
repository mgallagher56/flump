import { cva } from "@repo/ui/styled-system/css";

export const changeForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const totalLine = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "1",
    margin: 0,
    textStyle: "label.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const totalHint = cva({ base: { textStyle: "body.sm", color: "text.secondary" } });
