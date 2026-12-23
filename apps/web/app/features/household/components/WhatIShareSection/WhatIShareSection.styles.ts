import { cva } from "@repo/ui/styled-system/css";

export const shareStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "4", minWidth: 0 },
});

export const shareDivider = cva({
  base: {
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
    paddingTop: "4",
    display: "flex",
    flexDirection: "column",
    gap: "3",
  },
});

export const shareHeading = cva({
  base: { textStyle: "label.md", color: "text.primary", margin: 0 },
});

export const shareList = cva({
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
  },
});

export const shareItem = cva({
  base: {
    paddingBlock: "3",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: "border.subtle",
    _last: { borderBottomWidth: "0", paddingBottom: "0" },
  },
});

/** The switch that belongs to the account above it. */
export const shareSubItem = cva({
  base: { paddingTop: "3", paddingInlineStart: "4" },
});

export const shareMeta = cva({
  base: {
    display: "inline-flex",
    alignItems: "baseline",
    gap: "2",
    flexWrap: "wrap",
  },
});

export const shareBalance = cva({
  base: { fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" },
});

export const shareNote = cva({
  base: { textStyle: "body.sm", color: "text.secondary", margin: 0 },
});
