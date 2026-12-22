import { cva } from "@repo/ui/styled-system/css";

/** Under the result card and as wide as it, so the two read as one figure and its target. */
export const targetRoot = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "3",
    width: "100%",
    maxWidth: "28rem",
  },
});

export const targetHeading = cva({
  base: { margin: 0, textStyle: "heading.xs", color: "text.primary" },
});

export const targetLine = cva({
  base: {
    margin: 0,
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const targetForm = cva({
  base: { display: "flex", flexDirection: "column", gap: "3" },
});

export const targetField = cva({
  base: { maxWidth: "8rem" },
});

export const targetActions = cva({
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "2" },
});

export const targetStatus = cva({
  base: { display: "block", margin: 0, textStyle: "body.sm", color: "text.secondary" },
});
