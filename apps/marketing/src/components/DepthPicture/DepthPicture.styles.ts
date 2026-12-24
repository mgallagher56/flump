import { css, cva } from "@repo/ui/styled-system/css";

export const picture = css({ display: "block", width: "full", height: "16", overflow: "visible" });

export const bar = css({ fill: "currentColor" });

/** Dotted and dashed, as every estimate the site draws. */
export const line = cva({
  base: { fill: "none", stroke: "currentColor", strokeWidth: "3", strokeLinecap: "round" },
  variants: { dash: { dotted: { strokeDasharray: "1 7" }, dashed: { strokeDasharray: "8 7" } } },
});

export const target = css({ stroke: "chart.baseline", strokeWidth: "2" });
