import { cva } from "@repo/ui/styled-system/css";

const NARROW = "@container line-chart (max-width: 34rem)";
// Large text on a phone: only the last label has room.
const TIGHT = "@container line-chart (max-width: 11rem)";

export const chartPanel = cva({
  base: {
    paddingInline: { base: "4", md: "6" },
    paddingTop: "2.75rem",
    paddingBottom: "4",
    borderRadius: "lg",
    containerType: "inline-size",
    containerName: "line-chart",
    background: "color-mix(in srgb, currentColor 9%, transparent)",
    _dark: { background: "color-mix(in srgb, currentColor 13%, transparent)" },
    _highContrast: { color: "CanvasText", background: "Canvas" },
  },
  variants: {
    domain: {
      mortgage: { color: "chart.series1" },
      savings: { color: "chart.series2" },
      debt: { color: "chart.series3" },
      pension: { color: "chart.series6" },
    },
  },
});

export const chartPlot = cva({
  base: {
    display: "block",
    width: "100%",
    height: "12.5rem",
    overflow: "visible",
    "@container line-chart (max-width: 34rem)": { height: "9.5rem" },
  },
});

export const chartLine = cva({
  base: {
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.5",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    vectorEffect: "non-scaling-stroke",
  },
  variants: { dotted: { true: { strokeDasharray: "0 6" } } },
});

export const chartDot = cva({
  base: { fill: "currentColor", stroke: "currentColor", strokeWidth: "2" },
  variants: { open: { true: { fill: "surface.card" } } },
});

export const chartAxis = cva({
  base: {
    display: "block",
    width: "100%",
    height: "1.75rem",
    marginTop: "10",
    overflow: "visible",
  },
});

export const chartRule = cva({
  base: { stroke: "currentColor", opacity: "0.5" },
  variants: { wideOnly: { true: { [NARROW]: { display: "none" } } } },
});

export const chartWords = cva({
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

export const chartNotice = cva({ base: { marginTop: "4" } });

export const chartKey = cva({
  base: { display: "flex", flexDirection: "column", gap: "1" },
});

export const chartNote = cva({
  base: { margin: "0", textStyle: "body.sm", color: "text.secondary" },
});
