import { cva } from "@repo/ui/styled-system/css";

export const workPart = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "4",
    minWidth: 0,
    margin: 0,
    padding: 0,
    border: "none",
  },
});

export const workLegend = cva({
  base: { textStyle: "label.md", color: "text.primary", padding: 0, marginBottom: "2" },
});

export const workNote = cva({
  base: { margin: 0, textStyle: "body.sm", color: "text.secondary" },
});

export const workFigure = cva({
  base: {
    margin: 0,
    textStyle: "label.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const workTable = cva({
  base: { "--table-cell-py": "8px", "--table-cell-px": "8px" },
});

export const workRow = cva({ base: { whiteSpace: "normal" } });

export const workList = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    margin: 0,
    paddingInlineStart: "5",
    listStyleType: "disc",
    textStyle: "body.sm",
    color: "text.secondary",
  },
});
