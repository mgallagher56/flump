import { homeActionResult } from "@flump/copy/homeActions";
import type { HomeAction, HomeActionResult, HomeNow } from "@flump/copy/homeActions";
import { chartChoices } from "~/features/home-charts/chartsOnHome";
import type { HomeChartOnHome } from "~/features/home-charts/chartsOnHome";
import type { HomeChartsLoad } from "~/features/home-charts/homeCharts.server";
import type { HomeChoices } from "./useHomeChoices";

export interface HomeState extends Omit<HomeNow, "chartChoices" | "sectionOrder"> {
  choices: HomeChoices;
  charts: ReadonlyArray<HomeChartOnHome>;
  /** Null while the charts are closed to this person or their figures are not here. */
  load: HomeChartsLoad | null;
}

/** What an action saves, and what is said once it has been done. */
export const homeAction = (state: HomeState, action: HomeAction): HomeActionResult => {
  const { choices, load } = state;
  return homeActionResult(
    {
      ...state,
      sectionOrder: choices.dashboardWidgetOrder,
      chartChoices: load && chartChoices(choices, load.canCustomise, load.chartData),
    },
    action,
  );
};
