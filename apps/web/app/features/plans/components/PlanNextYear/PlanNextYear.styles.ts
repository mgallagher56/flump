import { cva } from "@repo/ui/styled-system/css";

const stack = { display: "flex", flexDirection: "column", minWidth: 0 } as const;

export const yearPart = cva({ base: { ...stack, gap: "4" } });

export const yearAnswer = cva({ base: { ...stack, gap: "2", margin: 0, padding: 0, border: 0 } });

export const yearLegend = cva({
  base: { marginBottom: "2", textStyle: "label.md", fontWeight: "semibold", color: "text.primary" },
});

export const yearList = cva({
  base: { ...stack, gap: "1", margin: 0, paddingLeft: "5", listStyleType: "disc" },
});

export const yearNote = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const yearTable = cva({
  base: { "--table-cell-px": { base: "4px", md: "8px" }, "& th": { whiteSpace: "normal" } },
});

export const yearSide = cva({
  base: { ...stack, alignItems: "flex-end", gap: "1", whiteSpace: "normal" },
});
