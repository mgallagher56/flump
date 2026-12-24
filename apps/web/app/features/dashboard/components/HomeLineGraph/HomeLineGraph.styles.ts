import { cva } from "@repo/ui/styled-system/css";

export const graphPanel = cva({
  base: {
    display: "flex",
    flexDirection: "column",
    gap: "2",
    minHeight: "6.5rem",
    paddingInline: "2",
    paddingTop: "3",
    paddingBottom: "2",
    borderRadius: "lg",
    containerType: "inline-size",
    containerName: "graph",
    background: "color-mix(in srgb, currentColor 9%, transparent)",
    _dark: { background: "color-mix(in srgb, currentColor 13%, transparent)" },
    _highContrast: { color: "CanvasText", background: "Canvas" },
    "@container sections (min-width: 33rem)": { minHeight: "7.75rem", paddingInline: "4" },
    "@container sections (min-width: 58.5rem)": { minHeight: "7rem" },
  },
  variants: {
    colour: {
      teal: { color: "chart.series1" },
      sage: { color: "chart.series2" },
      apricot: { color: "chart.series3" },
      sky: { color: "chart.series6" },
    },
  },
});

export const graphPlot = cva({
  base: { flex: "1 1 0px", width: "100%", minHeight: "0", overflow: "visible" },
});

export const graphLine = cva({
  base: {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    vectorEffect: "non-scaling-stroke",
  },
  variants: { dotted: { true: { strokeDasharray: "0 5" } } },
});

export const graphDot = cva({
  base: { fill: "currentColor", stroke: "currentColor", strokeWidth: "2" },
  variants: { open: { true: { fill: "surface.card" } } },
});

export const graphAxis = cva({
  base: { display: "block", width: "100%", height: "2.375rem", overflow: "visible" },
});

export const graphRule = cva({
  base: { stroke: "currentColor", opacity: "0.35" },
  variants: { tick: { true: { opacity: "0.7" } } },
});

export const graphLabel = cva({
  base: {
    textStyle: "numeric.sm",
    fontSize: "xs",
    fontVariantNumeric: "tabular-nums",
    _highContrast: { fill: "CanvasText" },
  },
  variants: {
    row: {
      amount: { fontWeight: "medium", fill: "text.primary" },
      month: { fontWeight: "normal", fill: "text.secondary" },
    },
    hideBelow: {
      "3.5rem": { "@container graph (max-width: 3.5rem)": { display: "none" } },
      "5.25rem": { "@container graph (max-width: 5.25rem)": { display: "none" } },
      "5.75rem": { "@container graph (max-width: 5.75rem)": { display: "none" } },
      "7.6rem": { "@container graph (max-width: 7.6rem)": { display: "none" } },
      "11.75rem": { "@container graph (max-width: 11.75rem)": { display: "none" } },
      "18.5rem": { "@container graph (max-width: 18.5rem)": { display: "none" } },
    },
  },
});
