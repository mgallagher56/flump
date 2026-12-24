import { cva, sva } from "@repo/ui/styled-system/css";

export const moneyInOut = sva({
  slots: [
    "stack",
    "bar",
    "legend",
    "legendItem",
    "totalRow",
    "lineRow",
    "lineName",
    "lineDates",
    "opener",
    "chevron",
    "text",
  ],
  base: {
    stack: {
      display: "flex",
      flexDirection: "column",
      gap: "4",
      minWidth: 0,
      "& th": { whiteSpace: "normal" },
      "& th, & td": { px: { smDown: "1.5" } },
    },
    bar: {
      display: "block",
      width: "100%",
      height: "1.75rem",
      borderRadius: "md",
      overflow: "hidden",
      "&[data-kind=against]": { height: "3.5rem" },
    },
    legend: {
      display: "flex",
      flexWrap: "wrap",
      columnGap: "5",
      rowGap: "2",
      listStyle: "none",
      m: "0",
      p: "0",
    },
    legendItem: {
      display: "flex",
      alignItems: "center",
      gap: "2",
      textStyle: "body.sm",
      color: "text.onCard.secondary",
    },
    totalRow: { "& th, & td": { fontWeight: "semibold", color: "text.primary" } },
    lineRow: { "& th": { fontWeight: "normal" } },
    lineName: { display: "block", ps: "4", color: "text.primary" },
    lineDates: { display: "block", ps: "4", textStyle: "body.sm", color: "text.muted" },
    opener: {
      display: "inline-flex",
      alignItems: "center",
      gap: "1.5",
      minHeight: "44px",
      p: "0",
      background: "transparent",
      border: "none",
      borderRadius: "sm",
      color: "inherit",
      font: "inherit",
      textAlign: "start",
      cursor: "pointer",
      _hover: { color: "primary" },
      _focusVisible: {
        outlineWidth: "2px",
        outlineStyle: "solid",
        outlineColor: "border.focusRing",
        outlineOffset: "2px",
      },
    },
    chevron: {
      display: "inline-flex",
      "[aria-expanded=true] > &": { transform: "rotate(180deg)" },
    },
    text: {
      m: "0",
      textStyle: "body.sm",
      color: "text.onCard.secondary",
      fontVariantNumeric: "tabular-nums",
    },
  },
});

export const partFill = cva({
  variants: {
    part: {
      income: { fill: "chart.primary", _highContrast: { fill: "CanvasText" } },
      goingOut: { fill: "chart.series5", _highContrast: { fill: "GrayText" } },
      saved: { fill: "chart.series2", _highContrast: { fill: "CanvasText" } },
      leftOver: { fill: "chart.other", _highContrast: { fill: "Highlight" } },
    },
  },
});

export const partSwatch = cva({
  base: {
    width: "3",
    height: "3",
    borderRadius: "sm",
    flexShrink: "0",
    _highContrast: { forcedColorAdjust: "none" },
  },
  variants: {
    part: {
      income: { background: "chart.primary", _highContrast: { background: "CanvasText" } },
      goingOut: { background: "chart.series5", _highContrast: { background: "GrayText" } },
      saved: { background: "chart.series2", _highContrast: { background: "CanvasText" } },
      leftOver: { background: "chart.other", _highContrast: { background: "Highlight" } },
    },
  },
});
