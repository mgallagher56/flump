import { cva } from "@repo/ui/styled-system/css";

export const body = cva({
  base: { display: "flex", flexDirection: "column", gap: "8px", margin: 0 },
});

export const line = cva({
  base: { margin: 0, fontVariantNumeric: "tabular-nums" },
});

export const invoiceList = cva({
  base: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" },
});

export const invoice = cva({
  base: {
    paddingBlock: "3",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
  },
});

export const name = cva({
  base: {
    margin: 0,
    marginBottom: "1",
    textStyle: "label.md",
    color: "text.primary",
    overflowWrap: "anywhere",
  },
});
