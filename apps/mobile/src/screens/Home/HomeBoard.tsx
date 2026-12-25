import {
  chartItemKey,
  chartOfItem,
  DEFAULT_HOME_SECTIONS,
  HOME_SECTION_KEYS,
  homeChartChoices,
  isExtraItem,
  isSectionItem,
  newHomeChart,
  resolveHomeCharts,
  resolveHomeLayout,
  savedChartIds,
} from "@flump/api-contract";
import type { HomeChart, HomeChartType } from "@flump/api-contract";
import { homeActionResult, homeItemName } from "@flump/copy/homeActions";
import type { HomeAction, HomeNow } from "@flump/copy/homeActions";
import { HOME_ARRANGE } from "@flump/copy/homeArrange";
import { HOME_CARD, HOME_NO_CARDS, HOME_SECTIONS, HOME_TAX_NOT_READ } from "@flump/copy/homeCards";
import type { HomeCardKey, HomeCardLink } from "@flump/copy/homeCards";
import { HOME_CHART_NAMES, HOME_CHARTS, homeChartWords } from "@flump/copy/homeCharts";
import type { HomeExtraCardPage } from "@flump/copy/homeExtraCards";
import type { HomeCardLines, HomeCards } from "@flump/finance-engine/home-cards";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import { randomUUID } from "expo-crypto";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ComponentRef, ReactNode } from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { AddChartList } from "../../components/AddChartList/AddChartList";
import { ArrangeList } from "../../components/ArrangeList/ArrangeList";
import { BottomSheet } from "../../components/BottomSheet/BottomSheet";
import { Button } from "../../components/Button/Button";
import { ChartEditor } from "../../components/ChartEditor/ChartEditor";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { HomeCard } from "../../components/HomeCard/HomeCard";
import { HomeChartCard } from "../../components/HomeChartCard/HomeChartCard";
import { HOME_CHART_ICONS } from "../../components/HomeChartCard/homeChartIcons";
import { HomeExtraCard } from "../../components/HomeExtraCard/HomeExtraCard";
import { HomeGrid, useHomePairs } from "../../components/HomeGrid/HomeGrid";
import { ProjectionNotice } from "../../components/ProjectionNotice/ProjectionNotice";
import { SaveFailure } from "../../components/SaveFailure/SaveFailure";
import { Skeleton } from "../../components/Skeleton/Skeleton";
import { Text } from "../../components/Text/Text";
import { CHECK_IN } from "../../copy/checkIn";
import type { AppProfile } from "../../data/profile";
import { EXTRA_CARD_LOOK, SECTION_CARD_LOOK } from "../../features/home/homeCardLooks";
import { useHomeChartData } from "../../features/home/useHomeChartData";
import type { HomeChartInputs } from "../../features/home/useHomeChartData";
import { useHomeExtraCards } from "../../features/home/useHomeExtraCards";
import type { ProfileSaves } from "../../features/settings/useProfileSaves";
import { isPageShown } from "../../navigation/pageSwitches";
import { useFocusAfterDraw } from "../../navigation/useFocusAfterDraw";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { AddCards } from "./AddCards";
import { createStyles } from "./HomeBoard.styles";
import { cardParts, drawsLine, hasCard, withGraph } from "./homeSectionCards";

export type OpenHomeCard = (
  key: HomeCardKey,
  to: HomeCardLink,
  taxYear: string | undefined,
) => void;

/** `id` is the saved plan or the account the page is about. */
export type OpenHomeExtraCard = (page: HomeExtraCardPage, id: string) => void;

export interface HomeBoardProps extends Omit<HomeChartInputs, "profileVersion"> {
  cards: HomeCards;
  lines: HomeCardLines | null;
  profile: AppProfile;
  saves: ProfileSaves;
  accountsOpen: boolean;
  onOpenCard: OpenHomeCard;
  onOpenExtraCard: OpenHomeExtraCard;
  onOpenPlan: () => void;
  onAddAccount: () => void;
  onAddBudget: () => void;
}

/** What the one sheet over Home shows. One sheet, as iOS opens no second while the first closes. */
type Step = { fromList: boolean } & (
  | { kind: "arrange" }
  /** Everything that can be done with one card or chart. */
  | { kind: "item"; key: string }
  | { kind: "addCard" }
  | { kind: "addChart" }
  | { kind: "edit"; chart: HomeChart; isNew: boolean }
);

interface Drawn {
  key: string;
  isChart: boolean;
  isWide: boolean;
  showsEstimate: boolean;
  node: ReactNode;
}

const stepId = (step: Step): string =>
  step.kind === "item" ? step.key : step.kind === "edit" ? `edit-${step.chart.id}` : step.kind;

/**
 * Home's cards and charts in the person's own order, mixed in one section as on web's Home, and the
 * sheet that changes them.
 */
export function HomeBoard({
  cards,
  lines,
  profile,
  saves,
  accountsOpen,
  onOpenCard,
  onOpenExtraCard,
  onOpenPlan,
  onAddAccount,
  onAddBudget,
  ...inputs
}: HomeBoardProps) {
  const { taxRecords, features, offline } = inputs;
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const amountsHidden = useAmountsHidden();
  const pairs = useHomePairs();

  const { dashboardWidgets, dashboardWidgetOrder, homeCharts, homeDefaultCharts, homeLayout } = {
    ...profile,
    ...saves.pending,
  };
  const chartsOpen = features?.includes("homeCharts") === true;
  const { data, plan } = useHomeChartData({
    ...inputs,
    // Nothing more is read while the charts are closed to this person.
    offline: offline || !chartsOpen,
    profileVersion: profile.updatedAt ?? null,
  });
  // With the plan not known (offline, or its read failed) the person's own list still shows.
  const canCustomise = plan ?? true;
  const savedCharts = { homeCharts, homeDefaultCharts };
  const chartChoices =
    chartsOpen && data
      ? homeChartChoices(
          savedCharts,
          canCustomise,
          (chart) => selectHomeChart(chart, data).kind !== "empty",
        )
      : null;
  const charts = chartsOpen
    ? resolveHomeCharts(savedCharts, canCustomise).map((chart) => ({ id: chart.id, chart }))
    : [];
  const sections = dashboardWidgets ?? DEFAULT_HOME_SECTIONS;
  const layout = resolveHomeLayout({
    homeLayout,
    sections,
    sectionOrder: dashboardWidgetOrder,
    chartIds: charts.map(({ id }) => id),
    keptChartIds: savedChartIds(savedCharts),
  });
  const extras = useHomeExtraCards({
    ...inputs,
    asked: layout.map(({ key }) => key).filter(isExtraItem),
  });

  const listed = HOME_SECTION_KEYS.filter((key) =>
    isPageShown(profile.enabledPages, key, { features, country: profile.country }),
  );
  const picked = listed.filter((key) => sections.includes(key));
  const waitsForTax = picked.includes("tax") && taxRecords.status !== "ready";
  const shownLines = amountsHidden ? null : lines;

  // One sheet for every step.
  const [step, setStep] = useState<Step>({ kind: "arrange", fromList: false });
  const [open, setOpen] = useState(false);
  const [failedIn, setFailedIn] = useState<"sheet" | "page" | null>(null);
  // What was just done, read out by the heading that takes a screen reader's focus next: an
  // announcement would be cut short by the move.
  const [done, setDone] = useState<string | null>(null);
  const withDone = (title: string) => (done === null ? title : `${done} ${title}`);
  // The step as it was opened, or null with the sheet closed: a save that ends late finds out here
  // whether its own step is still up.
  const view = useRef<Step | null>(null);
  const show = (next: Step) => {
    view.current = next;
    setStep(next);
    setOpen(true);
    setFailedIn(null);
    setDone(null);
  };
  /** Back to the list the step was opened from, or away. */
  const close = () => {
    if (view.current?.fromList) {
      show({ kind: "arrange", fromList: false });
      return;
    }
    view.current = null;
    setOpen(false);
    setFailedIn((place) => (place === "sheet" ? null : place));
  };
  // The button pressed has gone with its card, so the section's heading takes its place.
  // It can be scrolled off the screen by then, where VoiceOver never goes. And as the sheet goes,
  // React Native puts the focus back on that button itself, so the move waits for that to pass.
  const { target: heading, focusTarget: focusHeading } =
    useFocusAfterDraw<ComponentRef<typeof View>>();
  const toHeading = useRef(false);
  const onSheetGone = () => {
    if (toHeading.current) {
      toHeading.current = false;
      focusHeading();
    }
  };
  // It would open by itself once the connection is back. A chart half changed is worth that.
  useEffect(() => {
    if (offline && view.current?.kind !== "edit") {
      view.current = null;
      setOpen(false);
    }
  }, [offline]);
  // iOS says when the sheet has gone, and drops a focus asked for before that. Android does not.
  useEffect(() => {
    if (!open && Platform.OS === "android" && toHeading.current) {
      toHeading.current = false;
      focusHeading();
    }
  }, [open, focusHeading]);

  // Everything up to the first one whose figures are still being read, so nothing drawn moves.
  const drawn: Array<Drawn> = [];
  let waits = false;
  for (const { key, width } of layout) {
    const chart = charts.find(({ id }) => id === chartOfItem(key))?.chart;
    if (chart ? !data : isExtraItem(key) && extras.waits) {
      waits = true;
      break;
    }
    if (chart && data) {
      if (chartChoices?.charts.some(({ id }) => id === chart.id)) {
        const figures = selectHomeChart(chart, data);
        drawn.push({
          key,
          isChart: true,
          isWide: chart.width === "full",
          showsEstimate: Boolean(homeChartWords(chart, figures)?.badge),
          node: (
            <HomeChartCard
              chart={chart}
              figures={figures}
              onOptions={
                offline || plan === null
                  ? undefined
                  : () => show({ kind: "item", key, fromList: false })
              }
            />
          ),
        });
      }
    } else if (hasCard(key)) {
      if (picked.includes(key) && cards[key].hasData) {
        const { link, ...parts } = withGraph(key, cardParts(key, cards, amountsHidden), shownLines);
        drawn.push({
          key,
          isChart: false,
          isWide: width === "full",
          showsEstimate:
            (drawsLine(key) && Boolean(shownLines?.[key]?.estimate)) ||
            (key === "tax" && cards.tax.due !== null) ||
            (key === "debt" && cards.debt.debtFreeDate !== null),
          node: (
            <HomeCard
              {...SECTION_CARD_LOOK[key]}
              {...HOME_CARD[key]}
              {...parts}
              link={{
                label: link.label,
                onPress: () => onOpenCard(key, link.to, cards.rates?.ratesYear),
              }}
              testID={`home-card-${key}`}
            />
          ),
        });
      }
    } else {
      const extra = extras.cards.find(({ item }) => item === key);
      if (extra) {
        drawn.push({
          key,
          isChart: false,
          isWide: width === "full",
          showsEstimate: extra.badge !== null,
          node: (
            <HomeExtraCard view={extra} onOpen={() => onOpenExtraCard(extra.link.page, extra.id)} />
          ),
        });
      }
    }
  }

  const home: HomeNow = {
    sectionOrder: dashboardWidgetOrder,
    sections,
    layout,
    shown: drawn.map(({ key }) => key),
    charts,
    extras: extras.cards,
    // Nothing about the charts is saved until it is known whose choice they are.
    chartChoices: plan === null ? null : chartChoices,
  };
  const reset = homeActionResult(home, { type: "resetOrder" });
  const isDefaultOrder =
    reset.change.homeLayout?.map(({ key }) => key).join() === layout.map(({ key }) => key).join();

  /** Saves a change, then says what it did: a screen reader cannot see the cards move. */
  const act = async (
    action: HomeAction,
    said?: string,
    /** What takes the focus next says it. */
    saidElsewhere = false,
  ): Promise<boolean> => {
    const made = view.current;
    setFailedIn(null);
    const result = homeActionResult(home, action);
    const { pending } = saves;
    const saved = await saves.save(
      "home",
      {
        // With whatever is still being saved, so one that fails is made up by the next.
        ...(pending.homeLayout !== undefined && { homeLayout: pending.homeLayout }),
        ...(pending.dashboardWidgets !== undefined && {
          dashboardWidgets: pending.dashboardWidgets,
        }),
        ...(pending.dashboardWidgetOrder !== undefined && {
          dashboardWidgetOrder: pending.dashboardWidgetOrder,
        }),
        ...(pending.homeCharts !== undefined && { homeCharts: pending.homeCharts }),
        ...(pending.homeDefaultCharts !== undefined && {
          homeDefaultCharts: pending.homeDefaultCharts,
        }),
        ...result.change,
      },
      HOME_ARRANGE.saveFailed,
      { online: true },
    );
    if (saved) {
      if (!saidElsewhere || view.current !== made) {
        AccessibilityInfo.announceForAccessibility(said ?? result.said);
      }
    } else {
      setDone(null);
      setFailedIn(made && view.current ? "sheet" : "page");
    }
    return saved && view.current === made;
  };
  const takeOff = (key: string) => {
    const fromRow = view.current?.kind === "arrange";
    toHeading.current = !view.current?.fromList && !fromRow;
    if (!fromRow) {
      close();
      setDone(HOME_ARRANGE.taken(homeItemName(key, home)));
    }
    // In the list, the row that takes its place says it.
    void act({ type: "takeOff", key }, undefined, !fromRow || drawn.length > 1);
  };
  const pickChart = (type: HomeChartType) => {
    if (canCustomise) {
      show({
        kind: "edit",
        chart: newHomeChart(type, randomUUID()),
        isNew: true,
        fromList: view.current?.fromList ?? false,
      });
      return;
    }
    const toList = view.current?.fromList === true;
    close();
    if (toList) {
      setDone(HOME_ARRANGE.added(HOME_CHART_NAMES[type].name));
    }
    void act({ type: "saveChart", chart: newHomeChart(type, type) }, undefined, toList);
  };
  const saveChart = async ({ chart, isNew }: Extract<Step, { kind: "edit" }>) => {
    const { name } = HOME_CHART_NAMES[chart.type];
    const said = isNew ? HOME_ARRANGE.added(name) : HOME_CHARTS.changed(name);
    const toList = view.current?.fromList === true;
    // False too once the person has moved on to another step: that one stays up.
    if (await act({ type: "saveChart", chart }, said, toList)) {
      close();
      if (toList) {
        setDone(said);
      }
    }
  };

  const itemAt = step.kind === "item" ? drawn.findIndex(({ key }) => key === step.key) : -1;
  const item = drawn[itemAt];
  // The one whose choices are open was taken off elsewhere.
  const sheetOpen = open && !offline && !(step.kind === "item" && !item);
  const busy = saves.busy.has("home");
  const failure = saves.errors.home;
  const itemChart = charts.find(({ id }) => item && chartItemKey(id) === item.key)?.chart;

  return (
    <View style={styles.base} testID="home-board">
      <View
        ref={heading}
        accessible
        accessibilityRole="header"
        accessibilityLabel={open ? HOME_SECTIONS.heading : withDone(HOME_SECTIONS.heading)}
        style={styles.heading}
        testID="home-board-heading"
      />
      <SaveFailure
        message={failedIn === "page" || (failedIn && !sheetOpen) ? failure : null}
        testID="home-board-error"
      />
      {drawn.length > 0 ? (
        <HomeGrid items={drawn} />
      ) : waits || waitsForTax ? null : (
        <EmptyState
          title={HOME_NO_CARDS.title}
          description={
            picked.length === 0
              ? offline
                ? HOME_NO_CARDS.hiddenOffline
                : HOME_ARRANGE.noneLeft
              : accountsOpen
                ? HOME_NO_CARDS.setup
                : HOME_NO_CARDS.setupAccountsClosed
          }
          actions={
            offline || picked.length === 0
              ? []
              : [
                  accountsOpen
                    ? { label: HOME_NO_CARDS.addAccount, onPress: onAddAccount }
                    : { label: HOME_NO_CARDS.addBudget, onPress: onAddBudget },
                ]
          }
          testID="home-no-cards"
        />
      )}
      {waits ? <Skeleton label={HOME_ARRANGE.loadingCards} testID="home-board-loading" /> : null}
      {waitsForTax && offline ? (
        <Text textStyle="body.sm" color="secondary" testID="home-tax-offline">
          {HOME_TAX_NOT_READ.offline}
        </Text>
      ) : waitsForTax && taxRecords.status === "failed" ? (
        <ErrorState
          heading={HOME_TAX_NOT_READ.failed}
          body={CHECK_IN.loadErrorBody}
          retryLabel={CHECK_IN.tryAgain}
          testID="home-tax-error"
          retryTestID="home-tax-retry"
          onRetry={taxRecords.retry}
        />
      ) : null}
      {extras.failed.length > 0 ? (
        <Text textStyle="body.sm" color="secondary" testID="home-cards-not-read">
          {HOME_ARRANGE.cardsNotLoadedApp}
        </Text>
      ) : null}
      {offline || waits ? null : (
        <Button
          label={HOME_ARRANGE.start}
          icon="sliders-horizontal"
          variant="ghost"
          flush="start"
          size="sm"
          testID="home-change-page"
          onPress={() => show({ kind: "arrange", fromList: false })}
        />
      )}
      {drawn.some(({ showsEstimate }) => showsEstimate) ? (
        <ProjectionNotice testID="home-projection-notice" />
      ) : null}
      <BottomSheet
        visible={sheetOpen}
        step={stepId(step)}
        isForm={step.kind === "edit"}
        title={
          step.kind === "arrange"
            ? HOME_ARRANGE.start
            : step.kind === "item"
              ? homeItemName(step.key, home)
              : step.kind === "addCard"
                ? HOME_ARRANGE.addCard
                : step.kind === "addChart"
                  ? HOME_CHARTS.add
                  : HOME_CHART_NAMES[step.chart.type].name
        }
        spokenTitle={step.kind === "arrange" ? withDone(HOME_ARRANGE.start) : undefined}
        notice={
          <SaveFailure
            message={failedIn === "sheet" ? failure : null}
            testID="home-board-sheet-error"
          />
        }
        foot={
          step.kind === "edit" ? (
            <View style={styles.actions}>
              <Button
                label={step.isNew ? HOME_CHARTS.addToHome : HOME_CHARTS.save}
                pending={busy}
                testID="chart-editor-save"
                onPress={() => void saveChart(step)}
              />
              <Button
                label={HOME_CHARTS.cancel}
                variant="ghost"
                disabled={busy}
                testID="chart-editor-cancel"
                onPress={close}
              />
            </View>
          ) : undefined
        }
        testID="home-sheet"
        onDismiss={onSheetGone}
        onClose={close}
      >
        {step.kind === "arrange" ? (
          <>
            <Text color="secondary">
              {drawn.length > 0 ? HOME_ARRANGE.hintRows : HOME_ARRANGE.noneLeft}
            </Text>
            <ArrangeList
              items={drawn.map(({ key }) => {
                const type = charts.find(({ id }) => chartItemKey(id) === key)?.chart.type;
                const extra = extras.cards.find((each) => each.item === key);
                const look = type
                  ? HOME_CHART_ICONS[type]
                  : isSectionItem(key)
                    ? SECTION_CARD_LOOK[key]
                    : EXTRA_CARD_LOOK[extra?.card ?? "account"];
                return {
                  key,
                  name: homeItemName(key, home),
                  icon: "icon" in look ? look.icon : look.name,
                  tone: look.tone,
                  canChange: type === undefined || home.chartChoices !== null,
                };
              })}
              onMove={(key, to) => void act({ type: "move", key, to })}
              onChoose={(key) => show({ kind: "item", key, fromList: true })}
              onTakeOff={takeOff}
            />
            <View style={styles.actions}>
              <Button
                label={HOME_ARRANGE.addCard}
                icon="plus"
                variant="outline"
                testID="home-add-card"
                onPress={() => show({ kind: "addCard", fromList: true })}
              />
              {home.chartChoices ? (
                <Button
                  label={HOME_CHARTS.add}
                  icon="plus"
                  variant="outline"
                  testID="home-add-chart"
                  onPress={() => show({ kind: "addChart", fromList: true })}
                />
              ) : null}
              {/* Always drawn, so the sheet keeps its height when the order first changes. */}
              <Button
                label={HOME_ARRANGE.resetOrder}
                variant="ghost"
                disabled={isDefaultOrder}
                testID="home-reset-order"
                onPress={() => void act({ type: "resetOrder" })}
              />
            </View>
          </>
        ) : step.kind === "item" && item ? (
          <ItemChoices
            place={itemAt}
            last={drawn.length - 1}
            isWide={item.isWide}
            canWiden={pairs && (!item.isChart || (canCustomise && home.chartChoices !== null))}
            onChange={
              itemChart
                ? () =>
                    show(
                      canCustomise
                        ? {
                            kind: "edit",
                            chart: itemChart,
                            isNew: false,
                            fromList: step.fromList,
                          }
                        : { kind: "addChart", fromList: step.fromList },
                    )
                : undefined
            }
            onMove={(to) => void act({ type: "move", key: item.key, to })}
            onWiden={() => void act({ type: "widen", key: item.key, isWide: !item.isWide })}
            onTakeOff={() => takeOff(item.key)}
          />
        ) : step.kind === "addCard" ? (
          <AddCards
            {...inputs}
            cards={cards}
            sections={listed}
            layout={home.layout.map(({ key }) => key)}
            onCard={({ key, name, isOnHome }) =>
              void act(
                { type: isOnHome ? "takeOff" : "addCard", key },
                isOnHome ? HOME_ARRANGE.taken(name) : HOME_ARRANGE.added(name),
              )
            }
          />
        ) : step.kind === "addChart" && chartChoices && data ? (
          <AddChartList
            data={data}
            onHome={chartChoices.onHome}
            canAdd={chartChoices.canAdd}
            isFull={chartChoices.isFull}
            needsPlus={!canCustomise}
            onPick={pickChart}
            onOpenPlan={() => {
              view.current = null;
              setOpen(false);
              onOpenPlan();
            }}
          />
        ) : step.kind === "edit" && data ? (
          <ChartEditor
            chart={step.chart}
            data={data}
            offersWidth={pairs}
            onEdit={(chart) => setStep({ ...step, chart })}
          />
        ) : null}
      </BottomSheet>
    </View>
  );
}

/** What can be done with one card or chart. A move saves at once and leaves the sheet up. */
function ItemChoices({
  place,
  last,
  isWide,
  canWiden,
  onChange,
  onMove,
  onWiden,
  onTakeOff,
}: {
  /** Its place on Home, from 0. */
  place: number;
  last: number;
  isWide: boolean;
  /** There is room for two columns, and the width is this person's to choose. */
  canWiden: boolean;
  /** Changes what a chart counts. A card has nothing to change. */
  onChange?: () => void;
  onMove: (to: number) => void;
  onWiden: () => void;
  onTakeOff: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const moves = [
    { id: "top", label: HOME_ARRANGE.toTop, icon: "arrow-up", to: 0 },
    { id: "earlier", label: HOME_ARRANGE.earlier, icon: "chevron-up", to: place - 1 },
    { id: "later", label: HOME_ARRANGE.later, icon: "chevron-down", to: place + 1 },
    { id: "end", label: HOME_ARRANGE.toEnd, icon: "arrow-down", to: last },
  ] as const;
  return (
    <View style={styles.actions}>
      {onChange ? (
        <Button
          label={HOME_CHARTS.change}
          icon="sliders-horizontal"
          variant="outline"
          testID="home-item-change"
          onPress={onChange}
        />
      ) : null}
      {moves.map(({ id, label, icon, to }) => (
        <Button
          key={id}
          label={label}
          icon={icon}
          variant="outline"
          disabled={to < place ? place === 0 : place === last}
          testID={`home-item-${id}`}
          onPress={() => onMove(to)}
        />
      ))}
      {canWiden ? (
        <Button
          label={isWide ? HOME_ARRANGE.narrowerPlain : HOME_ARRANGE.widerPlain}
          icon="move-horizontal"
          variant="outline"
          testID="home-item-width"
          onPress={onWiden}
        />
      ) : null}
      <Button
        label={HOME_ARRANGE.takeOff}
        icon="eye-off"
        variant="outline"
        testID="home-item-take-off"
        onPress={onTakeOff}
      />
    </View>
  );
}
