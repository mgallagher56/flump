import { cva } from "@repo/ui/styled-system/css";

export const root = cva({
  base: { display: "flex", flexDirection: "column", gap: "24px", minWidth: 0 },
});

export const kindSection = cva({
  base: { display: "flex", flexDirection: "column", gap: "8px", minWidth: 0 },
});

export const kindHead = cva({
  base: {
    display: "flex",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: "16px",
    minWidth: 0,
  },
});

export const kindHeading = cva({
  base: { margin: 0, textStyle: "heading.md", color: "text.primary" },
});

/**
 * The first cell of a row: its tick, what it is, and anything to know about it. The tick's 44px
 * target is the space above the name, which keeps the name level with the other cells' first line.
 */
export const entryCell = cva({
  base: { verticalAlign: "top", width: { md: "55%" }, "--table-cell-py": { md: "0px" } },
  variants: {
    nested: { true: { paddingInlineStart: { base: "6", md: "{sizes.touch}" } }, false: {} },
  },
  defaultVariants: { nested: false },
});

/** A stacked table keeps its cells to one line on a wide screen; the words in here wrap. */
export const entryBody = cva({
  base: { whiteSpace: "normal", minWidth: { md: "10rem" }, paddingBottom: "8px" },
});

export const cell = cva({ base: { verticalAlign: "top" } });

/** A value and the line under it, together on the value side when the row stacks. */
export const valueStack = cva({
  base: { display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 },
  variants: {
    side: {
      end: { alignItems: "flex-end" },
      start: {
        alignItems: { base: "flex-end", md: "start" },
        textAlign: { base: "end", md: "start" },
      },
    },
  },
  defaultVariants: { side: "start" },
});

export const under = cva({
  base: {
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
    whiteSpace: "normal",
  },
});

/** Lines under a row's title, in line with it rather than with its tick box. */
export const detailList = cva({
  base: {
    listStyle: "none",
    margin: 0,
    paddingInlineStart: "{sizes.touch}",
    paddingBottom: "8px",
    display: "flex",
    flexDirection: "column",
    gap: "2px",
    textStyle: "body.sm",
    fontWeight: "normal",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

/** Staged text keeps its line breaks and wraps long words; it is rendered as plain text only. */
export const valueText = cva({
  base: { whiteSpace: "pre-wrap", overflowWrap: "anywhere" },
});

/** One note under a row's title: each starts on its own line. */
export const noteLine = cva({ base: { display: "block" } });

export const showRow = cva({ base: { paddingInlineStart: "36px" } });
