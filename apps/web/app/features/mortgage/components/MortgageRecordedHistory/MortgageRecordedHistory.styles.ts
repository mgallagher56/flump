import { cva } from "@repo/ui/styled-system/css";

export const stack = cva({
  base: { display: "flex", flexDirection: "column", gap: "16px", minWidth: 0 },
});

/** One part of the section (schedule, equity, savings) on the card surface. */
export const block = cva({
  base: {
    backgroundColor: "surface.card",
    borderRadius: "xl",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    boxShadow: "card",
    p: { base: "16px", md: "20px" },
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    minWidth: 0,
  },
});

export const blockTitle = cva({
  base: { textStyle: "heading.sm", color: "text.primary", margin: 0 },
});

export const blockText = cva({
  base: {
    textStyle: "body.md",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    margin: 0,
  },
});

/** The part's one figure: label, value and its working, wrapping at 375. */
export const figureRow = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    gap: "4px 8px",
    minWidth: 0,
  },
});

export const figureLabel = cva({
  base: { textStyle: "label.sm", color: "text.muted", fontVariantNumeric: "tabular-nums" },
});

/** Neutral ink whichever way the figure goes: the words carry the meaning (advice policy R1). */
export const figureValue = cva({
  base: {
    textStyle: "body.md",
    fontWeight: "semibold",
    color: "text.primary",
    fontVariantNumeric: "tabular-nums",
  },
});

/**
 * On the table element: headers wrap so the columns fit at 375, figures keep `nowrap` from
 * `Td numeric`. Positioned so the visually hidden caption stays inside the scroll box.
 */
export const monthTable = cva({
  base: {
    position: "relative",
    "& th": { whiteSpace: "normal", overflowWrap: "break-word" },
  },
});

export const legend = cva({
  base: { textStyle: "label.sm", color: "text.muted", margin: 0 },
});
