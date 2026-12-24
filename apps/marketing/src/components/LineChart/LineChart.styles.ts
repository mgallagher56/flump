import { css, cva } from "@repo/ui/styled-system/css";

/** Room over the plot for a mark on its highest point, and under it for the names. */
export const chart = css({
  display: "block",
  width: "full",
  height: "clamp(150px, 15vw, 190px)",
  py: "7",
  overflow: "visible",
});

export const line = cva({
  base: { fill: "none", stroke: "currentColor", strokeWidth: "3", strokeLinecap: "round" },
  variants: {
    dash: {
      solid: { strokeLinejoin: "round" },
      dotted: { strokeDasharray: "1 7" },
      dashed: { strokeDasharray: "8 7" },
    },
  },
});

export const under = css({ fill: "currentColor", opacity: "0.12" });

export const baseLine = css({ stroke: "chart.baseline", strokeWidth: "1" });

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
