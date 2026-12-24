import { cva } from "@repo/ui/styled-system/css";

/** Large text on a phone: only the last label has room. */
const TIGHT = "@container pay-line (max-width: 11rem)";
const NARROW = "@container pay-line (max-width: 34rem)";

export const linePanel = cva({
  base: {
    paddingInline: { base: "4", md: "6" },
    paddingTop: "2.75rem",
    paddingBottom: "4",
    borderRadius: "lg",
    containerType: "inline-size",
    containerName: "pay-line",
    background: "surface.subtle",
    color: "chart.series5",
    _highContrast: { color: "CanvasText", background: "Canvas" },
  },
});

export const linePlot = cva({
  base: {
    display: "block",
    width: "100%",
    height: "12.5rem",
    overflow: "visible",
    "@container pay-line (max-width: 34rem)": { height: "9.5rem" },
  },
});

export const payLine = cva({
  base: {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.5",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    vectorEffect: "non-scaling-stroke",
  },
});

export const lineDot = cva({
  base: { fill: "currentColor", stroke: "surface.subtle", strokeWidth: "2" },
});

export const lineAxis = cva({
  base: { display: "block", width: "100%", height: "1.75rem", marginTop: "4", overflow: "visible" },
});

export const lineRule = cva({
  base: { stroke: "currentColor", opacity: "0.5" },
  variants: { wideOnly: { true: { [NARROW]: { display: "none" } } } },
});

export const lineWords = cva({
  base: {
    textStyle: "numeric.sm",
    fontVariantNumeric: "tabular-nums",
    fill: "currentColor",
    color: "text.secondary",
    _highContrast: { color: "CanvasText" },
  },
  variants: {
    kind: {
      month: { fontWeight: "normal" },
      amount: { fontWeight: "medium" },
      now: { fontWeight: "semibold", color: "text.primary" },
    },
    wideOnly: { true: { [NARROW]: { display: "none" } } },
    tight: { true: { [TIGHT]: { display: "none" } } },
  },
});
