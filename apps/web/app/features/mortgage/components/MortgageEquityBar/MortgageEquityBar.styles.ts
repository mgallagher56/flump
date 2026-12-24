import { cva } from "@repo/ui/styled-system/css";

export const barStack = cva({ base: { display: "flex", flexDirection: "column", gap: "4" } });

export const barWords = cva({
  base: {
    margin: "0",
    textStyle: "body.sm",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const barTrack = cva({
  base: {
    display: "block",
    width: "100%",
    height: "1.75rem",
    borderRadius: "md",
    overflow: "hidden",
  },
});

export const barPart = cva({
  variants: {
    part: {
      owed: { fill: "chart.series1", _highContrast: { fill: "CanvasText" } },
      equity: { fill: "chart.other", _highContrast: { fill: "GrayText" } },
    },
  },
});

export const barGap = cva({
  base: { stroke: "surface.card", strokeWidth: "3", vectorEffect: "non-scaling-stroke" },
});

export const barKey = cva({
  base: {
    display: "grid",
    gridTemplateColumns: { base: "1fr", md: "1fr 1fr" },
    columnGap: "10",
    rowGap: "3",
    margin: "0",
  },
});

export const barRow = cva({
  base: { display: "flex", alignItems: "center", gap: "3", "& dt": { flex: "1 1 auto" } },
});

export const barSwatch = cva({
  base: {
    width: "3",
    height: "3",
    borderRadius: "sm",
    flexShrink: "0",
    _highContrast: { forcedColorAdjust: "none" },
  },
  variants: {
    part: {
      owed: { background: "chart.series1", _highContrast: { background: "CanvasText" } },
      equity: { background: "chart.other", _highContrast: { background: "GrayText" } },
    },
  },
});

export const barAmount = cva({ base: { margin: "0" } });

export const barNote = cva({
  base: { display: "block", textStyle: "body.sm", color: "text.secondary" },
});
