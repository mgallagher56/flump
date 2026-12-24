import { css, cva } from "@repo/ui/styled-system/css";

/**
 * The margins hold what is written over and under the plot, so £0 is the bottom edge of the drawing
 * and the tallest bar its top. `grow`: takes the height a taller neighbour gives the card.
 */
export const plot = cva({
  base: {
    display: "block",
    width: "full",
    minWidth: 0,
    height: "clamp(108px, 12vw, 150px)",
    mt: "6",
    mb: "7",
    overflow: "visible",
  },
  variants: { grow: { true: { flex: "1 0 auto" }, false: {} } },
});

export const barFill = cva({
  base: { fill: "currentColor" },
  variants: {
    faint: { true: { fillOpacity: "0.3", stroke: "currentColor", strokeWidth: "1.5" }, false: {} },
  },
});

export const markText = css({
  fill: "text.primary",
  textStyle: "body.sm",
  fontWeight: "bold",
  fontVariantNumeric: "tabular-nums",
});

export const tickText = css({
  fill: "text.secondary",
  fontSize: "xs",
  fontVariantNumeric: "tabular-nums",
});

export const zeroLine = css({ stroke: "chart.baseline", strokeWidth: "1" });

export const targetLine = css({
  stroke: "text.primary",
  strokeWidth: "2",
  strokeDasharray: "5 4",
});
