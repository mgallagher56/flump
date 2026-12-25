import {
  chartItemKey,
  chartOfItem,
  homeLayoutChange,
  isExtraCard,
  isSectionItem,
  moveHomeItem,
  orderSections,
} from "@flump/api-contract";
import type { HomeChart, HomeChartWidth, HomeLayoutItem } from "@flump/api-contract";
import { HOME_ARRANGE } from "@flump/copy/homeArrange";
import { HOME_SECTION } from "@flump/copy/homeCards";
import { HOME_CHART_NAMES } from "@flump/copy/homeCharts";
import { HOME_ACCOUNT_CARDS, HOME_EXTRA_CARD } from "@flump/copy/homeExtraCards";
import { chartChoices } from "~/features/home-charts/chartsOnHome";
import type { HomeChartOnHome } from "~/features/home-charts/chartsOnHome";
import type { HomeChartsLoad } from "~/features/home-charts/homeCharts.server";
import type { HomeExtraCardView } from "./homeExtraCards";
import type { HomeChoices, HomeChoicesChange } from "./useHomeChoices";

/** One change a person makes to what is on Home. */
export type HomeAction =
  | { type: "move"; key: string; to: number }
  | { type: "widen"; key: string; isWide: boolean }
  | { type: "takeOff"; key: string }
  | { type: "addCard"; key: string }
  | { type: "saveChart"; chart: HomeChart }
  | { type: "resetOrder" };

export interface HomeState {
  choices: HomeChoices;
  /** The sections the person chose, whether or not they have figures or their page is open. */
  sections: ReadonlyArray<string>;
  /** Everything on Home in order, drawn or not. */
  layout: ReadonlyArray<HomeLayoutItem>;
  /** The keys drawn now, in order. */
  shown: ReadonlyArray<string>;
  charts: ReadonlyArray<HomeChartOnHome>;
  /** The added cards, on Home or not, that have a name of their own. */
  extras: ReadonlyArray<Pick<HomeExtraCardView, "item" | "title">>;
  /** Null while the charts are closed to this person or their figures are not here. */
  load: HomeChartsLoad | null;
}

export interface HomeActionResult {
  change: HomeChoicesChange;
  /** Read out once it is done. */
  said: string;
}

/** What a card or chart is called while it is being moved. */
export function homeItemName(
  key: string,
  { charts, extras }: Pick<HomeState, "charts" | "extras">,
): string {
  if (isSectionItem(key)) {
    return HOME_SECTION[key].label;
  }
  const chart = charts.find(({ id }) => chartItemKey(id) === key);
  if (chart) {
    return HOME_CHART_NAMES[chart.chart.type].name;
  }
  return isExtraCard(key)
    ? HOME_EXTRA_CARD[key].title
    : (extras.find(({ item }) => item === key)?.title ?? HOME_ACCOUNT_CARDS.heading);
}

const isChart = ({ key }: HomeLayoutItem): boolean => chartOfItem(key) !== null;

const chartIds = (items: ReadonlyArray<HomeLayoutItem>): Array<string> =>
  items.flatMap(({ key }) => {
    const id = chartOfItem(key);
    return id === null ? [] : [id];
  });

/** What an action saves, and what is said once it has been done. */
export function homeAction(state: HomeState, action: HomeAction): HomeActionResult {
  const { choices, sections, layout, shown, charts, load } = state;
  const saveLayout = (next: ReadonlyArray<HomeLayoutItem>): HomeChoicesChange =>
    homeLayoutChange({ sections, sectionOrder: choices.dashboardWidgetOrder }, next);
  const chartsNow = load ? chartChoices(choices, load.canCustomise, load.chartData) : null;
  const reorder = (next: ReadonlyArray<HomeLayoutItem>): HomeChoicesChange => {
    const ids = chartIds(next);
    return {
      ...saveLayout(next),
      ...(chartsNow && ids.join() !== chartIds(layout).join() && chartsNow.arrange(ids)),
    };
  };
  const name = "key" in action ? homeItemName(action.key, state) : "";
  switch (action.type) {
    case "move":
      return {
        change: reorder(moveHomeItem(layout, shown, action.key, action.to)),
        said: HOME_ARRANGE.moved(name, action.to + 1, shown.length),
      };
    case "widen": {
      const width: HomeChartWidth = action.isWide ? "full" : "half";
      const said = action.isWide ? HOME_ARRANGE.madeWider(name) : HOME_ARRANGE.madeNarrower(name);
      const chart = charts.find(({ id }) => chartItemKey(id) === action.key)?.chart;
      if (chart) {
        return { change: chartsNow?.change({ ...chart, width }) ?? {}, said };
      }
      const next = layout.map((item) => (item.key === action.key ? { ...item, width } : item));
      return { change: saveLayout(next), said };
    }
    case "takeOff": {
      const id = chartOfItem(action.key);
      return {
        change: {
          ...saveLayout(layout.filter(({ key }) => key !== action.key)),
          ...(id !== null && chartsNow?.takeOff(id)),
        },
        said: HOME_ARRANGE.taken(name),
      };
    }
    case "addCard":
      return {
        change: saveLayout([...layout, { key: action.key }]),
        said: HOME_ARRANGE.added(name),
      };
    case "saveChart": {
      const key = chartItemKey(action.chart.id);
      const isOnHome = layout.some((item) => item.key === key);
      return {
        change: {
          ...(!isOnHome && saveLayout([...layout, { key }])),
          ...(isOnHome ? chartsNow?.change(action.chart) : chartsNow?.add(action.chart)),
        },
        said: HOME_ARRANGE.added(HOME_CHART_NAMES[action.chart.type].name),
      };
    }
    case "resetOrder": {
      const inOrder: Array<string> = orderSections(
        layout.flatMap(({ key }) => (isSectionItem(key) ? [key] : [])),
      );
      const first = layout
        .filter(({ key }) => isSectionItem(key))
        .toSorted((a, b) => inOrder.indexOf(a.key) - inOrder.indexOf(b.key));
      const others = layout.filter((item) => !isSectionItem(item.key) && !isChart(item));
      return {
        change: {
          ...saveLayout([...first, ...others, ...layout.filter(isChart)]),
          // The sections that are not shown go back to their places too.
          dashboardWidgetOrder: [],
        },
        said: HOME_ARRANGE.orderReset,
      };
    }
  }
}
