import { cva } from "@repo/ui/styled-system/css";

export const body = cva({
  base: { display: "flex", flexDirection: "column", gap: "8px", margin: 0 },
});

export const line = cva({
  base: { margin: 0 },
});

/** One block per change. */
export const change = cva({
  base: { minWidth: 0 },
});

export const fieldList = cva({
  base: { listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" },
});

export const field = cva({
  base: {
    paddingBlock: "3",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: "border.subtle",
  },
});

export const fieldName = cva({
  base: { margin: 0, marginBottom: "1", textStyle: "label.md", color: "text.primary" },
});

/** "Now" above "After", each value beside its word and with the rest of the width to itself. */
export const values = cva({
  base: {
    display: "grid",
    gridTemplateColumns: "auto minmax(0, 1fr)",
    columnGap: "3",
    rowGap: "1",
    margin: 0,
    "& dt": { color: "text.muted" },
    "& dd": { margin: 0, color: "text.primary" },
  },
});

/** Staged text wraps and keeps its line breaks, as plain text only. */

export const valueText = cva({
  base: { whiteSpace: "pre-wrap", overflowWrap: "anywhere" },
});
