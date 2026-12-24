import { cva } from "@repo/ui/styled-system/css";

/**
 * A chart colour for the example pictures, set as the text colour so one class paints an SVG shape
 * (`fill: currentColor`) and an HTML mark alike. A person or category keeps its tone wherever it
 * appears (data-viz rule 5) and always has its name or mark beside it, never colour alone.
 *
 * In light only `teal` holds small white words: `sky` and `sage` are under 4.5:1 against a card, so
 * words on them must be large (20px bold).
 */
export const chartTone = cva({
  variants: {
    tone: {
      teal: { color: "chart.series1" },
      sky: { color: "chart.series6" },
      sage: { color: "chart.series2" },
      apricot: { color: "chart.series3" },
      slate: { color: "chart.other" },
    },
  },
});

export type ChartTone = "teal" | "sky" | "sage" | "apricot" | "slate";
