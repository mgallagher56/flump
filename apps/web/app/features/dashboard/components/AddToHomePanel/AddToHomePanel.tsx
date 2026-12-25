import { HOME_CHART_TYPES, isExtraCard } from "@flump/api-contract";
import type { HomeChartType } from "@flump/api-contract";
import {
  HOME_AREA_NAMES,
  HOME_ARRANGE,
  HOME_CARD_AREA,
  HOME_CHART_AREA,
} from "@flump/copy/homeArrange";
import type { HomeArea } from "@flump/copy/homeArrange";
import { HOME_SECTION } from "@flump/copy/homeCards";
import { HOME_CHARTS } from "@flump/copy/homeCharts";
import { HOME_ACCOUNT_CARDS, HOME_EXTRA_CARD } from "@flump/copy/homeExtraCards";
import { HOME_LINE_BADGE } from "@flump/copy/homeLines";
import { isChartClosed } from "@flump/finance-engine/home-charts";
import { CircleCheck } from "@flump/icons/web";
import type { IconComponent } from "@flump/icons/web";
import {
  Button,
  DELTA_PANEL_COPY,
  Heading,
  Icon,
  IconTile,
  InlineAlert,
  Sheet,
  StatusBadge,
} from "@repo/ui";
import { useState } from "react";
import type { FC, ReactNode } from "react";
import { ChartKind } from "~/features/home-charts/components/ChartKind/ChartKind";
import type { HomeChartsLoad } from "~/features/home-charts/homeCharts.server";
import { PlusPrompt } from "~/features/plus/components/PlusPrompt/PlusPrompt";
import type { DashboardWidgetKey } from "~/utils/pageConfig";
import type { HomeExtraCardView } from "../../homeExtraCards";
import { extraCardColour, SECTION_COLOURS, SECTION_TILE_TONE } from "../../sectionColours";
import type { SectionColour } from "../../sectionColours";
import type { ListedFigure } from "../../sectionFigure";
import { EXTRA_CARD_ICONS, WIDGET_ICONS } from "../../widgetIcons";
import {
  areaList,
  kindBadge,
  kindCard,
  kindFigure,
  kindHint,
  kindList,
  kindName,
  kindSection,
  panelStack,
  panelText,
} from "./AddToHomePanel.styles";

export interface AddableCard {
  key: DashboardWidgetKey;
  /** There is something to draw. A card on Home without it waits for its figures. */
  hasFigures: boolean;
  /** The person's own figure. */
  figure: ListedFigure | null;
}

export interface AddableCharts {
  load: HomeChartsLoad;
  /** The kinds of chart on Home now. */
  onHome: ReadonlyArray<HomeChartType>;
  /** The kinds this person can add: all of them with Flump Plus, else a default they took off. */
  canAdd: (type: HomeChartType) => boolean;
  /** Home holds as many charts as it can. */
  isFull: boolean;
}

export interface AddToHomePanelProps {
  open: boolean;
  cards: ReadonlyArray<AddableCard>;
  /** The cards beside the sections, each with the person's own figure. Null until they are read. */
  extras: { cards: ReadonlyArray<HomeExtraCardView> | null; hasFailed: boolean };
  /** The key of everything on Home. */
  layout: ReadonlyArray<string>;
  /** Null while the charts are closed to this person or could not be read. */
  charts: AddableCharts | null;
  onOpenChange: (open: boolean) => void;
  /** Adds a card, or takes off one that is on Home. */
  onCard: (card: { key: string; isOnHome: boolean }) => void;
  onChart: (type: HomeChartType) => void;
  returnFocusTo: () => HTMLElement | null;
}

type Area = HomeArea | "all";
const AREAS: ReadonlyArray<Area> = ["all", "netWorth", "budget", "savings", "debt", "tax"];

interface KindProps {
  id: string;
  isOnHome: boolean;
  /** Whether a press takes it off again, rather than adding another. */
  isToggle?: boolean;
  onPress?: (() => void) | undefined;
  children: ReactNode;
}

/** One card or chart in the list, with a badge when it is on Home. */
const Kind: FC<KindProps> = ({ id, isOnHome, isToggle = false, onPress, children }) => {
  const inside = (
    <>
      {children}
      {isOnHome ? (
        <span className={kindBadge()}>
          <StatusBadge icon={<Icon icon={CircleCheck} size="sm" />} size="sm" variant="neutral">
            {HOME_CHARTS.onHome}
          </StatusBadge>
        </span>
      ) : null}
    </>
  );
  return onPress ? (
    <button
      aria-pressed={isToggle ? isOnHome : undefined}
      className={kindCard({ isButton: true })}
      data-testid={id}
      id={id}
      type="button"
      onClick={onPress}
    >
      {inside}
    </button>
  ) : (
    <div className={kindCard()} data-testid={id} id={id}>
      {inside}
    </div>
  );
};

interface ListedCard {
  key: string;
  name: string;
  icon: IconComponent;
  colour: SectionColour;
  figure: ListedFigure | null;
  hint: string;
}

interface CardListProps {
  heading: string;
  hint?: string;
  cards: ReadonlyArray<ListedCard>;
  layout: ReadonlyArray<string>;
  onCard: AddToHomePanelProps["onCard"];
}

/** Cards to add, each with the person's own figure, or the reason it has none. */
const CardList: FC<CardListProps> = ({ heading, hint, cards, layout, onCard }) => (
  <section className={kindSection()}>
    <Heading as="h3" size="sm">
      {heading}
    </Heading>
    {hint ? <p className={panelText()}>{hint}</p> : null}
    <ul className={kindList()}>
      {cards.map(({ key, name, icon, colour, figure, hint: about }) => {
        const isOnHome = layout.includes(key);
        return (
          <li key={key}>
            <Kind
              id={`add-card-${key.replace(":", "-")}`}
              isOnHome={isOnHome}
              isToggle
              onPress={() => onCard({ key, isOnHome })}
            >
              <span className={kindName()}>
                <IconTile colouredIcon icon={icon} tone={SECTION_TILE_TONE[colour]} />
                {name}
              </span>
              {figure === null ? null : (
                <span className={kindFigure()}>
                  {figure.figure}
                  {figure.badge === null ? null : (
                    <StatusBadge size="sm" variant="neutral">
                      {figure.badge === "unverified"
                        ? DELTA_PANEL_COPY.unverifiedBadge
                        : HOME_LINE_BADGE}
                    </StatusBadge>
                  )}
                </span>
              )}
              <span className={kindHint()}>{about}</span>
            </Kind>
          </li>
        );
      })}
    </ul>
  </section>
);

/** "Add a card or chart": every one there is, by area, and which are on Home. */
export const AddToHomePanel: FC<AddToHomePanelProps> = ({
  open,
  cards,
  extras,
  layout,
  charts,
  onOpenChange,
  onCard,
  onChart,
  returnFocusTo,
}) => {
  const [area, setArea] = useState<Area>("all");
  const isIn = (its: HomeArea) => area === "all" || area === its;
  const cardsHere = cards.filter(({ key }) => isIn(HOME_CARD_AREA[key]));
  const others = extras.cards ?? [];
  // One on Home with nothing to show yet can still be taken off.
  const waiting = extras.cards
    ? layout.filter(isExtraCard).filter((key) => !others.some(({ card }) => card === key))
    : [];
  const extrasHere = [
    ...others.flatMap(({ item, card, title, label, figure, badge }) =>
      card === "account"
        ? []
        : [
            {
              key: item,
              card,
              name: title,
              figure: { figure, badge },
              hint: label,
              area: HOME_EXTRA_CARD[card].area,
            },
          ],
    ),
    ...waiting.map((card) => ({
      key: card,
      card,
      name: HOME_EXTRA_CARD[card].title,
      figure: null,
      hint: HOME_ARRANGE.waiting,
      area: HOME_EXTRA_CARD[card].area,
    })),
  ].filter((each) => isIn(each.area));
  const accounts = isIn(HOME_ACCOUNT_CARDS.area)
    ? others.filter(({ card }) => card === "account")
    : [];
  const listed: ReadonlyArray<ListedCard> = [
    ...cardsHere.map(({ key, hasFigures, figure }) => ({
      key,
      name: HOME_SECTION[key].label,
      icon: WIDGET_ICONS[key],
      colour: SECTION_COLOURS[key],
      figure,
      hint: hasFigures ? HOME_SECTION[key].description : HOME_ARRANGE.waiting,
    })),
    ...extrasHere.map(({ card, ...each }) => ({
      ...each,
      icon: EXTRA_CARD_ICONS[card],
      colour: extraCardColour(card),
    })),
  ];
  const chartData = charts?.load.chartData;
  const openTypes = chartData
    ? HOME_CHART_TYPES.filter((type) => !isChartClosed(type, chartData))
    : [];
  const types = openTypes.filter((type) => isIn(HOME_CHART_AREA[type]));
  const areas = AREAS.filter(
    (each) =>
      each === "all" ||
      others.some(({ card }) =>
        card === "account" ? HOME_ACCOUNT_CARDS.area === each : HOME_EXTRA_CARD[card].area === each,
      ) ||
      cards.some(({ key }) => HOME_CARD_AREA[key] === each) ||
      openTypes.some((type) => HOME_CHART_AREA[type] === each),
  );
  return (
    <Sheet
      description={HOME_ARRANGE.addHint}
      id="add-to-home"
      open={open}
      returnFocusTo={returnFocusTo}
      side="right"
      title={HOME_ARRANGE.add}
      onOpenChange={onOpenChange}
    >
      <div className={panelStack()}>
        <div className={areaList()}>
          {areas.map((each) => (
            <Button
              aria-pressed={area === each}
              data-testid={`add-to-home-area-${each}`}
              id={`add-to-home-area-${each}`}
              key={each}
              size="sm"
              variant={area === each ? "secondary" : "ghost"}
              onClick={() => setArea(each)}
            >
              {HOME_AREA_NAMES[each]}
            </Button>
          ))}
        </div>
        {listed.length > 0 ? (
          <CardList cards={listed} heading={HOME_ARRANGE.cards} layout={layout} onCard={onCard} />
        ) : null}
        {extras.hasFailed ? (
          <InlineAlert tone="danger">{HOME_ARRANGE.cardsNotLoaded}</InlineAlert>
        ) : extras.cards ? null : (
          <output className={panelText()}>{HOME_ARRANGE.loadingCards}</output>
        )}
        {accounts.length > 0 ? (
          <CardList
            cards={accounts.map(({ item, title, label, figure, badge }) => ({
              key: item,
              name: title,
              icon: EXTRA_CARD_ICONS.account,
              colour: extraCardColour("account"),
              figure: { figure, badge },
              hint: label,
            }))}
            heading={HOME_ACCOUNT_CARDS.heading}
            hint={HOME_ACCOUNT_CARDS.hint}
            layout={layout}
            onCard={onCard}
          />
        ) : null}
        {charts && types.length > 0 ? (
          <section className={kindSection()}>
            <Heading as="h3" size="sm">
              {HOME_ARRANGE.charts}
            </Heading>
            {charts.isFull ? <p className={panelText()}>{HOME_CHARTS.most}</p> : null}
            {charts.load.canCustomise ? null : <PlusPrompt kind="homeCharts" refused />}
            <ul className={kindList()}>
              {types.map((type) => (
                <li key={type}>
                  <Kind
                    id={`add-chart-${type}`}
                    isOnHome={charts.onHome.includes(type)}
                    onPress={
                      !charts.isFull && charts.canAdd(type) ? () => onChart(type) : undefined
                    }
                  >
                    <ChartKind data={charts.load.chartData} type={type} />
                  </Kind>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </Sheet>
  );
};
