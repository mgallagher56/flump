import { homeItemName } from "@flump/copy/homeActions";
import { chartsOnHome } from "~/features/home-charts/chartsOnHome";
import { HomeChartCard } from "~/features/home-charts/components/HomeChartCard/HomeChartCard";
import { ArrangeBar } from "./components/ArrangeBar/ArrangeBar";
import { HomeItemControls } from "./components/HomeItemControls/HomeItemControls";
import { HomePanels } from "./components/HomePanels/HomePanels";
import { homeAction } from "./homeActions";
import { HomeDrag } from "./useHomeDrag";

/** What Home needs only once it has drawn: its charts, and every way to change the page. */
export const homeBoardParts = {
  ArrangeBar,
  HomeChartCard,
  HomeDrag,
  HomeItemControls,
  HomePanels,
  chartsOnHome,
  homeAction,
  homeItemName,
};

export type HomeBoardParts = typeof homeBoardParts;
