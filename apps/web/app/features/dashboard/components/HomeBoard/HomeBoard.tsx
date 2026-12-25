import {
  chartItemKey,
  chartOfItem,
  HOME_SECTION_ORDER,
  resolveHomeLayout,
  savedChartIds,
} from "@flump/api-contract";
import type { HomeLayoutItem } from "@flump/api-contract";
import type { HomeAction, HomeChoicesChange } from "@flump/copy/homeActions";
import { HOME_ARRANGE } from "@flump/copy/homeArrange";
import { HOME_SECTIONS } from "@flump/copy/homeCards";
import { homeGridSpans } from "@flump/copy/homeGrid";
import { InlineAlert, ProjectionNotice, VisuallyHidden } from "@repo/ui";
import { useMemo, useRef, useState } from "react";
import type { FC, ReactNode } from "react";
import type { HomeChartOnHome, HomeChartPlace } from "~/features/home-charts/chartsOnHome";
import type { HomeChartsPlan } from "~/features/home-charts/homeCharts.server";
import { useHomeChartsLoad } from "~/features/home-charts/useHomeChartsLoad";
import { DEFAULT_DASHBOARD_WIDGETS } from "~/utils/pageConfig";
import type { DashboardWidgetKey } from "~/utils/pageConfig";
import type { HomeState } from "../../homeActions";
import type { HomeBoardParts } from "../../homeBoardParts";
import type { HomeExtraCardView } from "../../homeExtraCards";
import type { ListedFigure } from "../../sectionFigure";
import { useFocusNext } from "../../useFocusNext";
import { useHomeCardOffers } from "../../useHomeCardOffers";
import { useHomeChoices } from "../../useHomeChoices";
import type { HomeChoices } from "../../useHomeChoices";
import { DashboardEmptyState } from "../DashboardEmptyState/DashboardEmptyState";
import { ExtraCard } from "../ExtraCard/ExtraCard";
import type { HomePanel } from "../HomePanels/HomePanels";
import {
  boardContent,
  boardGrid,
  boardRegion,
  boardRoom,
  boardSlot,
  boardWait,
} from "./HomeBoard.styles";

/** A section's card, drawn when it has figures. */
export interface HomeBoardCard {
  key: DashboardWidgetKey;
  /** Null while there is nothing to show. */
  card: ReactNode | null;
  /** Its figure in words, for the list of cards to add. Null without one. */
  figure?: ListedFigure | null;
  /** It shows an estimate, so the page carries its one notice. */
  showsEstimate: boolean;
}

export interface HomeBoardProps {
  /** The net worth card, which stays at the top. */
  children: ReactNode;
  /** One for each section whose page is open to this person. */
  cards: ReadonlyArray<HomeBoardCard>;
  /** The cards the person added themselves, beside their sections. */
  extraCards?: ReadonlyArray<HomeExtraCardView>;
  /** Where the charts go, or null while they are not open to this person. */
  charts: HomeChartsPlan | null;
  /** What net worth counts, which the charts follow. */
  basis: string;
  saved: HomeChoices;
  /** Saves to the profile, or null to keep changes on this page only. */
  onSave: ((change: HomeChoicesChange) => Promise<void>) | null;
  /** What the page needs to draw charts and be changed, once it has arrived. */
  parts: HomeBoardParts | null;
  isArranging: boolean;
  onArranging: (isArranging: boolean) => void;
  accountsOpen: boolean;
}

const TITLE_ID = "dashboard-sections-title";
export const CHANGE_PAGE_ID = "home-change-page";
const NO_CHARTS: ReadonlyArray<HomeChartOnHome> = [];
const NO_CARDS: ReadonlyArray<HomeExtraCardView> = [];
const NO_PLACES: ReadonlyArray<HomeChartPlace> = [];

const keysOf = (items: ReadonlyArray<HomeLayoutItem> | null | undefined) =>
  items?.map(({ key }) => key).join();

/**
 * Home's cards and charts in the person's own order, mixed in one section, and what changes them.
 * The charts' places are known from the start, so nothing moves when their figures arrive.
 */
export const HomeBoard: FC<HomeBoardProps> = ({
  children,
  cards: sectionCards,
  extraCards = NO_CARDS,
  charts: plan,
  basis,
  saved,
  onSave,
  parts,
  isArranging,
  onArranging,
  accountsOpen,
}) => {
  const { choices, hasFailed, save } = useHomeChoices({ profile: saved, onSave });
  const { load, hasFailed: hasNoCharts } = useHomeChartsLoad(plan !== null, basis);
  const [panel, setPanel] = useState<HomePanel>(null);
  // Read when the person first changes the page: the page itself needs only the ones on it.
  const offers = useHomeCardOffers((isArranging || panel?.kind === "add") && onSave !== null);
  const [said, setSaid] = useState("");
  const [dragged, setDragged] = useState<{ key: string; order: ReadonlyArray<string> } | null>(
    null,
  );
  // The control that opened the panel, which takes focus back when it closes.
  const [openedFrom, setOpenedFrom] = useState(CHANGE_PAGE_ID);
  const focusNext = useFocusNext();
  const grid = useRef<HTMLUListElement>(null);

  const charts = useMemo(
    () =>
      parts && load
        ? parts.chartsOnHome(
            { homeCharts: choices.homeCharts, homeDefaultCharts: choices.homeDefaultCharts },
            load.canCustomise,
            load.chartData,
          )
        : NO_CHARTS,
    [parts, load, choices.homeCharts, choices.homeDefaultCharts],
  );
  const places: ReadonlyArray<HomeChartPlace> =
    parts && load ? charts : (plan?.places ?? NO_PLACES);
  const sections = choices.dashboardWidgets ?? DEFAULT_DASHBOARD_WIDGETS;
  const layout = resolveHomeLayout({
    homeLayout: choices.homeLayout,
    sections,
    sectionOrder: choices.dashboardWidgetOrder,
    chartIds: places.map(({ id }) => id),
    keptChartIds: savedChartIds(choices),
  });
  // One added just now is drawn from the list it was added from, until the page is read again.
  const extras = [
    ...extraCards,
    ...(offers.cards ?? NO_CARDS).filter(
      ({ item }) => !extraCards.some((onPage) => onPage.item === item),
    ),
  ];
  const cardFor = new Map<string, { card: ReactNode | null; showsEstimate: boolean }>([
    ...sectionCards.map((card) => [card.key, card] as const),
    ...extras.map(
      (view) =>
        [
          view.item,
          { card: <ExtraCard view={view} />, showsEstimate: view.badge !== null },
        ] as const,
    ),
  ]);
  const drawn = layout.flatMap(({ key, width }) => {
    const chartId = chartOfItem(key);
    const place = places.find(({ id }) => id === chartId);
    if (place) {
      return place.isShown && !hasNoCharts
        ? [{ key, isChart: true, isWide: place.width === "full" }]
        : [];
    }
    return cardFor.get(key)?.card ? [{ key, isChart: false, isWide: width === "full" }] : [];
  });
  const shown = drawn.map(({ key }) => key);
  const order = dragged?.order ?? shown;
  const items = order
    .map((key) => drawn.find((item) => item.key === key))
    .filter((item) => item !== undefined);
  const narrow = homeGridSpans(items, 2, true);
  const two = homeGridSpans(items, 2);
  const three = homeGridSpans(items, 3);

  const home: HomeState = { choices, sections, layout, shown, charts, extras, load };
  const act = async (action: HomeAction): Promise<boolean> => {
    if (!parts) {
      return false;
    }
    const result = parts.homeAction(home, action);
    setSaid(result.said);
    const isSaved = await save(result.change);
    if (!isSaved) {
      setSaid("");
    }
    return isSaved;
  };
  const openPanel = (next: HomePanel, from: string) => {
    setOpenedFrom(from);
    setPanel(next);
  };
  const takeOff = (key: string) => {
    void act({ type: "takeOff", key });
    focusNext(isArranging ? "home-arrange-bar" : TITLE_ID);
  };
  const move = (key: string, to: number) => {
    void act({ type: "move", key, to });
    focusNext(`home-move-${key}`);
  };

  // Nothing is changed until everything that could be is here.
  const isReady = parts !== null && (plan === null || load !== null || hasNoCharts);
  const canArrange = isArranging && isReady;
  const hasTakenOff = sectionCards.some(({ key, card }) => card && !sections.includes(key));
  const showsEstimate = items.some(
    ({ key }) =>
      cardFor.get(key)?.showsEstimate ||
      charts.some((chart) => chart.showsEstimate && chartItemKey(chart.id) === key),
  );

  const contentOf = (key: string): ReactNode => {
    const chart = charts.find(({ id }) => id === chartOfItem(key));
    if (!chart || !parts) {
      return cardFor.get(key)?.card ?? <div aria-hidden="true" className={boardWait()} />;
    }
    const optionsId = `home-chart-${chart.id}-options`;
    return (
      <parts.HomeChartCard
        chart={chart.chart}
        figures={chart.figures}
        hasMenu={!canArrange}
        onChange={() =>
          openPanel(
            load?.canCustomise
              ? { kind: "edit", chart: chart.chart, isNew: false }
              : { kind: "add" },
            optionsId,
          )
        }
        onTakeOff={() => takeOff(key)}
      />
    );
  };

  return (
    <section
      aria-labelledby={TITLE_ID}
      className={boardRegion()}
      data-testid="dashboard-sections"
      id="dashboard-sections"
    >
      <VisuallyHidden as="h2" id={TITLE_ID} tabIndex={-1}>
        {HOME_SECTIONS.heading}
      </VisuallyHidden>
      {canArrange ? (
        <parts.ArrangeBar
          canReset={
            keysOf(parts.homeAction(home, { type: "resetOrder" }).change.homeLayout) !==
            keysOf(layout)
          }
          onAdd={() => openPanel({ kind: "add" }, "home-arrange-add")}
          onDone={() => {
            onArranging(false);
            focusNext(CHANGE_PAGE_ID);
          }}
          onReset={() => void act({ type: "resetOrder" })}
        />
      ) : null}
      {children}
      {hasFailed && !panel ? (
        <InlineAlert tone="danger">{HOME_ARRANGE.saveFailed}</InlineAlert>
      ) : null}
      {hasNoCharts ? <InlineAlert tone="danger">{HOME_ARRANGE.chartsNotLoaded}</InlineAlert> : null}

      {items.length === 0 ? (
        <DashboardEmptyState
          accountsOpen={accountsOpen}
          reason={hasTakenOff ? "hidden" : "setup"}
          onAdd={isReady ? () => openPanel({ kind: "add" }, "dashboard-empty-add") : undefined}
        />
      ) : (
        <div className={boardRoom()} data-card-row="tall">
          <ul className={boardGrid()} ref={grid}>
            {items.map(({ key, isChart, isWide }, i) => {
              return (
                <li
                  className={boardSlot({
                    isArranging: canArrange,
                    isDragged: dragged?.key === key,
                    narrowColumns: narrow[i]?.columns,
                    narrowRows: narrow[i]?.rows,
                    twoColumns: two[i]?.columns,
                    twoRows: two[i]?.rows,
                    threeColumns: three[i]?.columns,
                    threeRows: three[i]?.rows,
                  })}
                  data-dragging={dragged?.key === key ? "" : undefined}
                  data-home-item={key}
                  data-testid={`home-item-${key}`}
                  data-wide={!isChart && narrow[i]?.columns === 2 ? "" : undefined}
                  key={key}
                >
                  <div className={boardContent()} data-home-content="" inert={canArrange}>
                    {contentOf(key)}
                  </div>
                  {canArrange ? (
                    <parts.HomeItemControls
                      canWiden={isChart ? Boolean(load?.canCustomise) : true}
                      count={items.length}
                      isDragged={dragged?.key === key}
                      isWide={isWide}
                      itemKey={key}
                      name={parts.homeItemName(key, home)}
                      place={i}
                      onAction={(action) => {
                        if (action.type === "move") {
                          move(action.key, action.to);
                        } else if (action.type === "takeOff") {
                          takeOff(action.key);
                        } else {
                          void act(action);
                        }
                      }}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {canArrange ? (
        <parts.HomeDrag
          arrangement={JSON.stringify([order, narrow, two, three])}
          grid={grid}
          order={shown}
          onDrag={setDragged}
          onDrop={move}
        />
      ) : null}

      {/* The page's one projection notice, at the foot of the first section that needs it. */}
      {showsEstimate ? <ProjectionNotice /> : null}
      <VisuallyHidden aria-live="polite" id="home-board-status">
        {said}
      </VisuallyHidden>
      {parts && isReady ? (
        <parts.HomePanels
          cards={HOME_SECTION_ORDER.flatMap((key) => {
            const card = sectionCards.find((each) => each.key === key);
            return card
              ? [
                  {
                    key,
                    hasFigures: card.card !== null,
                    figure: card.figure ?? null,
                  },
                ]
              : [];
          })}
          extras={offers}
          home={home}
          panel={panel}
          returnFocusTo={() => document.getElementById(openedFrom)}
          onAction={act}
          onPanel={setPanel}
        />
      ) : null}
    </section>
  );
};
