import { createElement } from "react";
import { HomeCard } from "../HomeCard/HomeCard";
import { homeCardStates } from "../HomeCard/HomeCard.states";
import { HomeChartCard } from "../HomeChartCard/HomeChartCard";
import { homeChartCardStates } from "../HomeChartCard/HomeChartCard.states";
import type { HomeGridProps } from "./HomeGrid";

const card = (key: string, isWide = false) => ({
  key,
  isChart: false,
  isWide,
  node: createElement(HomeCard, { ...homeCardStates.amount, testID: `home-card-${key}` }),
});
const chart = {
  key: "chart",
  isChart: true,
  isWide: false,
  node: createElement(HomeChartCard, Object.values(homeChartCardStates)[0]),
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const homeGridStates = {
  mixed: { items: [chart, card("first"), card("second")] },
  wideFirst: { items: [card("first", true), card("second"), card("third")] },
} satisfies Record<string, HomeGridProps>;
