import { cva } from "@repo/ui/styled-system/css";

export const budgetViewStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "page.section", minWidth: 0 },
});

export const linesStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const lineList = cva({
  base: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" },
});

export const lineRow = cva({
  base: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "4",
    paddingBlock: "3",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    _last: { borderBottomWidth: "0" },
  },
});

export const lineInfo = cva({
  base: { display: "flex", flexDirection: "column", gap: "0.5", minWidth: 0 },
});

export const lineName = cva({
  base: { textStyle: "body.md", color: "text.primary", margin: 0, overflowWrap: "anywhere" },
  variants: { heading: { true: { textStyle: "label.md" } } },
});

export const lineMeta = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

/** The amount, over what it was converted from. */
export const lineAmount = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-end", textAlign: "end" },
});

export const lineFigure = cva({
  base: { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" },
});

export const noteText = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});

export const householdFooter = cva({
  base: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: "4" },
});
