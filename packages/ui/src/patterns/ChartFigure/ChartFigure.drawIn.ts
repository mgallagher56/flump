/**
 * Draws a chart's marks in the first time it is seen (`useDrawOnce` puts `data-draw` on the element
 * that holds the drawing). A window opens over the finished chart, so the axes, the gridlines and
 * the scale are there from the start and no mark ever shows a figure that is not its own. At rest
 * nothing here applies, and on paper the chart is always whole.
 *
 * For the web app's Panda `globalCss`: keyed on the attribute, so it ships once and only as CSS
 * (app redesign G11). The layer that holds every series of bars rises, so a stack rises as one; in a
 * chart drawn by hand that is the element marked `data-draws-up`, or `data-draws-across` for lines.
 */
export const chartDrawInGlobalCss = {
  "@media screen and (prefers-reduced-motion: no-preference)": {
    // The play state is part of the shorthand, so holding a chart that is below the fold never
    // depends on which of two rules comes later in the sheet.
    "[data-draw]": {
      "--chart-draw": "token(durations.draw) token(easings.standard) both var(--chart-play,)",
    },
    "[data-draw=waiting]": { "--chart-play": "paused" },
    "[data-draw] :is(.recharts-line, .recharts-area, [data-draws-across])": {
      animation: "drawAcross var(--chart-draw)",
    },
    "[data-draw] :is(g:has(> .recharts-bar), [data-draws-up])": {
      animation: "drawUp var(--chart-draw)",
    },
    "[data-draw] .recharts-reference-dot": { animation: "drawEnd var(--chart-draw)" },
  },
};
