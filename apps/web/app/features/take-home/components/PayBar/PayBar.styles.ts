import { cva } from "@repo/ui/styled-system/css";

export const barStack = cva({ base: { display: "flex", flexDirection: "column", gap: "5" } });

export const barWords = cva({ base: { fontVariantNumeric: "tabular-nums" } });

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
      takeHome: { fill: "chart.series1", _highContrast: { fill: "CanvasText" } },
      incomeTax: { fill: "chart.series4", _highContrast: { fill: "GrayText" } },
      nationalInsurance: { fill: "chart.series5", _highContrast: { fill: "CanvasText" } },
      pension: { fill: "chart.series6", _highContrast: { fill: "GrayText" } },
      studentLoan: { fill: "chart.other", _highContrast: { fill: "CanvasText" } },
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
  base: { display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: "3", minHeight: "8" },
});

export const barSwatch = cva({
  base: {
    width: "3",
    height: "3",
    marginInlineEnd: "2",
    borderRadius: "sm",
    flexShrink: "0",
    _highContrast: { forcedColorAdjust: "none" },
  },
  variants: {
    part: {
      takeHome: { background: "chart.series1", _highContrast: { background: "CanvasText" } },
      incomeTax: { background: "chart.series4", _highContrast: { background: "GrayText" } },
      nationalInsurance: {
        background: "chart.series5",
        _highContrast: { background: "CanvasText" },
      },
      pension: { background: "chart.series6", _highContrast: { background: "GrayText" } },
      studentLoan: { background: "chart.other", _highContrast: { background: "CanvasText" } },
    },
  },
});

export const barLabel = cva({
  base: { display: "flex", alignItems: "center", gap: "1", flex: "1 1 auto", minWidth: "0" },
});

export const barShare = cva({
  base: {
    margin: "0",
    marginInlineStart: "auto",
    color: "text.secondary",
    fontVariantNumeric: "tabular-nums",
  },
});

export const barAmount = cva({
  base: { margin: "0", minWidth: "5rem", textAlign: "end", fontVariantNumeric: "tabular-nums" },
});
