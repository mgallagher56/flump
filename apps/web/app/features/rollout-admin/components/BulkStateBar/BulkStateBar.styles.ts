import { cva } from "@repo/ui/styled-system/css";

export const bulkBar = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: "3",
    rowGap: "1",
    minWidth: "0",
    margin: "0",
    padding: "3",
    borderRadius: "lg",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border.strong",
    backgroundColor: "surface.card",
    boxShadow: "raised",
  },
});

/** How many are selected, with Clear beside it. */
export const bulkCount = cva({
  base: { display: "flex", alignItems: "center", gap: "2" },
});

export const bulkSummary = cva({
  base: {
    margin: "0",
    textStyle: "label.md",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const bulkActions = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2" },
});

export const bulkLabel = cva({
  base: { textStyle: "body.sm", color: "text.secondary" },
});
