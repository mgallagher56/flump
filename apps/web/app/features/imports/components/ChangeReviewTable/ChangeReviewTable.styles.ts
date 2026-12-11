import { cva } from "@repo/ui/styled-system/css";

export const root = cva({
  base: { display: "flex", flexDirection: "column", gap: "24px", minWidth: 0 },
});

export const kindSection = cva({
  base: { display: "flex", flexDirection: "column", gap: "16px", minWidth: 0 },
});

export const kindHeading = cva({
  base: { margin: 0, textStyle: "heading.md", color: "text.primary" },
});

export const groupHeading = cva({
  base: { margin: 0, textStyle: "heading.sm", color: "text.primary" },
});

export const rowList = cva({
  base: {
    listStyle: "none",
    margin: 0,
    padding: 0,
    display: "flex",
    flexDirection: "column",
    gap: "12px",
    minWidth: 0,
  },
});

export const rowItem = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    minWidth: 0,
    padding: "16px",
    borderRadius: "lg",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "border",
    backgroundColor: "surface.card",
    fontVariantNumeric: "tabular-nums",
  },
  variants: {
    unavailable: {
      true: { backgroundColor: "surface.sunken" },
      false: {},
    },
  },
  defaultVariants: { unavailable: false },
});

export const rowHead = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: "8px",
    minWidth: 0,
  },
});

export const fieldTable = cva({
  base: { minWidth: 0, fontVariantNumeric: "tabular-nums" },
});

/** Staged text keeps its line breaks and wraps long words; it is rendered as plain text only. */
export const valueText = cva({
  base: { whiteSpace: "pre-wrap", overflowWrap: "anywhere" },
});

/** One note under a change's title: each starts on its own line. */
export const noteLine = cva({
  base: { display: "block" },
});
