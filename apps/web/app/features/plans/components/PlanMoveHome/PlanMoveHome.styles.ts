import { cva } from "@repo/ui/styled-system/css";

export const moveNote = cva({ base: { margin: 0, textStyle: "body.sm", color: "text.secondary" } });

export const moveFigure = cva({
  base: {
    margin: 0,
    textStyle: "label.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const moveWorked = cva({
  base: { display: "flex", flexDirection: "column", gap: "2", minWidth: 0 },
});
