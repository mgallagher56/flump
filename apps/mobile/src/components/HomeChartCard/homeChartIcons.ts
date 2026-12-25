import type { HomeChartType } from "@flump/api-contract";
import type { IconTileProps } from "../IconTile/IconTile";

/** Each kind of chart's stamp, in the ink of the area it is about, as web's `HOME_CHART_ICONS`. */
export const HOME_CHART_ICONS: Readonly<
  Record<HomeChartType, Readonly<Pick<IconTileProps, "name" | "tone">>>
> = {
  pie: { name: "chart-pie", tone: "rose" },
  line: { name: "chart-line", tone: "teal" },
  bar: { name: "banknote", tone: "rose" },
  steps: { name: "trending-up", tone: "teal" },
  ownAndOwe: { name: "scale", tone: "teal" },
  blocks: { name: "layout-grid", tone: "accent" },
  goalMarks: { name: "piggy-bank", tone: "sage" },
  thenAndNow: { name: "arrow-up-down", tone: "accent" },
  inAndOut: { name: "coins", tone: "rose" },
  datesAhead: { name: "calendar-days", tone: "rose" },
  daysWorked: { name: "calendar-check", tone: "rose" },
  taxSteps: { name: "receipt", tone: "violet" },
};
