import { sva } from "@repo/ui/styled-system/css";

const ROW_LINE = {
  borderTopWidth: "1px",
  borderTopStyle: "solid",
  borderTopColor: "border.subtle",
} as const;

const GRID_ROWS = {
  "&[data-row=income]": { gridRow: { lg: "2" } },
  "&[data-row=goingOut]": { gridRow: { lg: "3" } },
  "&[data-row=saved]": { gridRow: { lg: "4" } },
  "&[data-row=leftOver]": { gridRow: { lg: "5" }, fontWeight: "semibold" },
} as const;

/**
 * From `lg` the list and its months are `display: contents`, so every month's button and figures
 * are cells of one grid: each keeps to its row and takes the next free column.
 */
export const monthsLayout = sva({
  slots: [
    "scroll",
    "grid",
    "labels",
    "corner",
    "label",
    "list",
    "month",
    "head",
    "columnName",
    "year",
    "rowName",
    "note",
    "rowResult",
    "figures",
    "cell",
    "amount",
    "spoken",
    "detail",
  ],
  base: {
    scroll: { overflowX: "auto", minWidth: 0, position: "relative" },
    grid: {
      display: { base: "block", lg: "grid" },
      gridTemplateColumns: { lg: "auto repeat(12, minmax(max-content, 1fr))" },
      fontVariantNumeric: "tabular-nums",
      px: { lg: "3" },
      py: { lg: "2" },
    },
    labels: { display: { base: "none", lg: "contents" } },
    corner: { gridRow: "1", gridColumn: "1" },
    label: {
      ...ROW_LINE,
      ...GRID_ROWS,
      gridColumn: "1",
      p: "2",
      textStyle: "body.sm",
      color: "text.muted",
      whiteSpace: "nowrap",
    },
    list: { display: { base: "block", lg: "contents" }, listStyle: "none", m: "0", p: "0" },
    month: {
      display: { base: "block", lg: "contents" },
      color: "text.primary",
      "&[data-timing=past]": { color: "text.muted" },
      "&:not(:first-child)": { base: ROW_LINE, lg: { borderTopWidth: "0" } },
    },
    head: {
      gridRow: { lg: "1" },
      display: { base: "grid", lg: "block" },
      gridTemplateColumns: "minmax(5.5rem, 1fr) minmax(0, 4rem) minmax(7rem, auto)",
      alignItems: "center",
      columnGap: "3",
      width: "100%",
      minHeight: "44px",
      px: { base: "4", lg: "1.5" },
      py: "2",
      background: "transparent",
      border: "none",
      borderRadius: "md",
      color: "inherit",
      font: "inherit",
      textAlign: { base: "start", lg: "end" },
      cursor: "pointer",
      _hover: { background: "surface.hover" },
      _expanded: { background: "primary.subtle", color: "text.primary" },
      _focusVisible: {
        outlineWidth: "2px",
        outlineStyle: "solid",
        outlineColor: "border.focusRing",
        outlineOffset: "-2px",
      },
    },
    columnName: {
      display: { base: "none", lg: "block" },
      textStyle: "label.md",
      "[data-timing=current] &": { textDecoration: "underline", textUnderlineOffset: "4px" },
    },
    year: { display: "block", textStyle: "caption", color: "text.muted" },
    rowName: {
      display: { base: "block", lg: "none" },
      gridColumn: "1",
      minWidth: 0,
      textStyle: "body.md",
    },
    note: {
      display: { base: "block", lg: "none" },
      gridColumn: "1 / -1",
      textStyle: "body.sm",
      color: "text.muted",
      overflowWrap: "anywhere",
    },
    rowResult: {
      gridColumn: "3",
      display: { base: "block", lg: "none" },
      textAlign: "end",
      textStyle: "body.sm",
      "&[data-short]": { fontWeight: "semibold" },
    },
    figures: { display: { base: "none", lg: "contents" }, m: "0" },
    cell: {
      ...ROW_LINE,
      ...GRID_ROWS,
      px: "1.5",
      py: "2",
      textStyle: "body.sm",
      textAlign: "end",
    },
    amount: {
      m: "0",
      whiteSpace: "nowrap",
      "[data-short] > &": { whiteSpace: "normal", maxWidth: "5rem", marginInlineStart: "auto" },
    },
    spoken: { srOnly: true },
    detail: {
      gridRow: { lg: "6" },
      gridColumn: { lg: "1 / -1" },
      ...ROW_LINE,
      px: { base: "4", lg: "2" },
      py: "4",
      color: "text.primary",
    },
  },
});

export const monthBar = sva({
  slots: ["track", "leftOver", "short", "middle"],
  base: {
    track: { display: { base: "block", lg: "none" }, gridColumn: "2", width: "100%", height: "3" },
    leftOver: { fill: "chart.primary", _highContrast: { fill: "CanvasText" } },
    short: { fill: "chart.other", _highContrast: { fill: "GrayText" } },
    middle: { stroke: "chart.baseline", strokeWidth: "1", vectorEffect: "non-scaling-stroke" },
  },
});
