import { chartItemKey, newHomeChart } from "@flump/api-contract";
import type { HomeChart, HomeChartType } from "@flump/api-contract";
import type { HomeAction } from "@flump/copy/homeActions";
import type { FC } from "react";
import { chartChoices } from "~/features/home-charts/chartsOnHome";
import { ChartEditor } from "~/features/home-charts/components/ChartEditor/ChartEditor";
import type { HomeState } from "../../homeActions";
import type { HomeExtraCardView } from "../../homeExtraCards";
import { AddToHomePanel } from "../AddToHomePanel/AddToHomePanel";
import type { AddableCard } from "../AddToHomePanel/AddToHomePanel";

/** The panel open over Home: the list to add from, or one chart's choices. */
export type HomePanel = { kind: "add" } | { kind: "edit"; chart: HomeChart; isNew: boolean } | null;

export interface HomePanelsProps {
  panel: HomePanel;
  onPanel: (panel: HomePanel) => void;
  home: HomeState;
  cards: ReadonlyArray<AddableCard>;
  /** The cards beside the sections, once they have been read. */
  extras: { cards: ReadonlyArray<HomeExtraCardView> | null; hasFailed: boolean };
  /** Does it and says it. False when it could not be saved. */
  onAction: (action: HomeAction) => Promise<boolean>;
  /** The control that opened the panel. */
  returnFocusTo: () => HTMLElement | null;
}

/** The panels opened from Home to add a card or chart, or to change a chart. */
export const HomePanels: FC<HomePanelsProps> = ({
  panel,
  onPanel,
  home,
  cards,
  extras,
  onAction,
  returnFocusTo,
}) => {
  const { load, choices } = home;
  const pick = (type: HomeChartType) => {
    if (load?.canCustomise) {
      onPanel({ kind: "edit", chart: newHomeChart(type, crypto.randomUUID()), isNew: true });
    } else {
      void onAction({ type: "saveChart", chart: newHomeChart(type, type) });
    }
  };
  return (
    <>
      <AddToHomePanel
        cards={cards}
        extras={extras}
        layout={home.layout.map(({ key }) => key)}
        charts={load && { load, ...chartChoices(choices, load.canCustomise, load.chartData) }}
        open={panel?.kind === "add"}
        returnFocusTo={returnFocusTo}
        onCard={({ key, isOnHome }) =>
          void onAction({ type: isOnHome ? "takeOff" : "addCard", key })
        }
        onChart={pick}
        onOpenChange={(open) => onPanel(open ? { kind: "add" } : null)}
      />
      {panel?.kind === "edit" && load ? (
        <ChartEditor
          chart={panel.chart}
          data={load.chartData}
          isNew={panel.isNew}
          key={chartItemKey(panel.chart.id)}
          open
          returnFocusTo={returnFocusTo}
          onOpenChange={() => onPanel(null)}
          onSave={(chart) => onAction({ type: "saveChart", chart })}
        />
      ) : null}
    </>
  );
};
