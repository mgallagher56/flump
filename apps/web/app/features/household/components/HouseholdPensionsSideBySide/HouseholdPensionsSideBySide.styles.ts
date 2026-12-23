import { cva } from "@repo/ui/styled-system/css";

export const pensionsGrid = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", md: "1fr 1fr" },
    gap: "4",
    minWidth: 0,
  },
});

export const pensionColumn = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    minWidth: 0,
  },
});

export const pensionColumnTitle = cva({
  base: { textStyle: "label.md", color: "text.primary", margin: 0 },
});

export const pensionList = cva({
  base: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" },
});

export const pensionRow = cva({
  base: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "4",
    paddingBlock: "2.5",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    _last: { borderBottomWidth: "0" },
  },
});

export const pensionName = cva({
  base: { textStyle: "body.md", color: "text.primary", margin: 0 },
});

/** The balance and, under it, what it was converted from, both to the right edge. */
export const pensionAmounts = cva({
  base: { display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "0.5" },
});

export const pensionBalance = cva({
  base: { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" },
});

export const pensionSubtotal = cva({
  base: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: "4",
    paddingTop: "3",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border",
  },
});

export const pensionSubtotalLabel = cva({
  base: { textStyle: "label.sm", color: "text.secondary", margin: 0 },
});

export const pensionNote = cva({
  base: { textStyle: "body.sm", color: "text.secondary", marginTop: "3", marginBottom: 0 },
});
