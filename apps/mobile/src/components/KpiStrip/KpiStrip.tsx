import { STRIP, spokenPounds } from "@flump/copy/home";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import type { FigureWorking as FigureWorkingModel } from "@flump/finance-engine/accounts";
import type {
  HomeStrip,
  HomeStripFirstCell,
  HomeStripSecondCell,
} from "@flump/finance-engine/home-strip";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { useWindowDimensions, View } from "react-native";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { FigureWorking } from "../FigureWorking/FigureWorking";
import { InfoTip } from "../InfoTip/InfoTip";
import { Money } from "../Money/Money";
import { formatWholePounds } from "../Money/Money";
import { Text } from "../Text/Text";
import { createStyles, skeletonHeights, stacks } from "./KpiStrip.styles";

/** One action under a card or the strip's prompt (a link or a button). */
interface KpiAction {
  label: string;
  onPress: () => void;
  testID?: string;
}

/**
 * One figure for a screen other than Home (the Budget tab's money in and going out, S10; the Debt
 * and Mortgage screens' figures, S11).
 */
interface KpiItem {
  /** Names the card's test id: `<testID>-<key>`. */
  key: string;
  label: string;
  /** Pounds, or null when unknown: "Not set", never £0. Ignored when `text` is given. */
  value: number | null;
  /** A figure already in words ("January 2030", "4.5%", "Not paid off"), shown in place of pounds. */
  text?: string;
  caption?: string | null;
  /** Plain-English explanation behind an `InfoTip` beside the label, as web's `KpiCard`. */
  explain?: string;
  /** The engine's working for a calculated figure (G15): its button beside the label, over `explain`. */
  working?: FigureWorkingModel | null;
  /** With no figure: the one way to add it (web's `emptyAction`). */
  emptyAction?: KpiAction;
  /** With no figure: why it is left out, in place of an action (web's text `emptyAction`). */
  emptyNote?: string;
  /**
   * With no figure: the words in its place, as web's `notSetLabel` ("No expenses recorded"),
   * keeping `emptyAction`. Defaults to "Not set".
   */
  notSetLabel?: string;
}

export interface KpiStripProps {
  /** The engine's `selectHomeStrip` answer. Absent while loading. */
  strip?: HomeStrip | null;
  /**
   * Figures drawn as they are, in place of Home's strip (the Budget tab, S10): two cards with the
   * same layout rules. With `emptyPrompt` and no items, the one prompt stands in for them.
   */
  items?: ReadonlyArray<KpiItem>;
  /** With `items`: one sentence in place of the cards, when both figures are unknown (web's rule). */
  emptyPrompt?: string;
  /** With `emptyPrompt`: its one button (the Debt screen's "Add a rate", S11). */
  emptyAction?: KpiAction;
  /** Waiting for the figures: two cells of still blocks, the size of the cells that replace them. */
  loading?: boolean;
  /** Opens the Budget tab's setup wizard to add a budget. Home's strip only. */
  onAddBudget?: () => void;
  /** Opens the Budget tab's setup wizard to add spending. Home's strip only. */
  onAddSpending?: () => void;
  /**
   * With `items`: every figure on its own line at any text size, as web's strip of four stacks on a
   * phone (the Retirement screen, S21). Off by default: two sit side by side, and four two by two. It applies on a phone
   * or a narrow page only: on a wide page up to four figures share one row, as web's strip from `sm`.
   */
  stackAll?: boolean;
  /** Defaults to "kpi-strip". */
  testID?: string;
}

type Styles = ReturnType<typeof createStyles>;

/** The most figures web's strip puts in one row (its `columns` is capped at 4). */
const ONE_ROW_MOST = 4;

interface KpiCardProps {
  label: string;
  /** Pounds; null is unknown ("Not set"); absent for a refused figure, which shows its notice. */
  value?: number | null;
  /** A figure already in words, shown and read in place of pounds. */
  text?: string;
  /** Under an unknown figure: why it is left out. */
  note?: string;
  /** The line under the figure (or the refusal's notice), when there is one. */
  caption?: string | null;
  /** Its own control under the group (the income-only link). */
  action?: ReactNode;
  /** Plain-English explanation shown via an `InfoTip` toggle beside the label. */
  explain?: string;
  /** The figure's working (G15), in place of `explain`: "How this is worked out". */
  working?: FigureWorkingModel | null;
  testID: string;
  /** The group's test id, naming what the card shows ("kpi-strip-pension"). */
  groupTestID: string;
  stacked: boolean;
  /** Two by two: half the strip's width, so the row wraps after two. */
  half?: boolean;
  styles: Styles;
}

/**
 * One KPI card (W1 spec 2.2): the figure card with the fainter figure grain, its label and foot
 * in `text.muted` (5.2:1 over the figure grain in Midnight) (lifted in Midnight, ruling 5). The label, the figure and its caption
 * are read out as one item ("Left over each month,
 * £125, From your budget"). A link stays its own control under the group; when an `InfoTip` is
 * present it sits beside the label as web's `KpiCard` does.
 */
/**
 * Side by side, the two cards' label areas share the taller one's height, so when one label wraps
 * and the other does not the figures still sit level (web's KpiStrip subgrid rows). Each card
 * reports its label area's own height; the row hands back the tallest.
 */
interface LabelLevel {
  minHeight: number | undefined;
  report: (key: string, height: number) => void;
}
const LabelLevelContext = createContext<LabelLevel | null>(null);

function LevelRow({
  style,
  testID,
  children,
}: {
  style: StyleProp<ViewStyle>;
  testID: string;
  children: ReactNode;
}) {
  const [heights, setHeights] = useState<Readonly<Record<string, number>>>({});
  const report = useCallback((key: string, height: number) => {
    setHeights((prev) => (prev[key] === height ? prev : { ...prev, [key]: height }));
  }, []);
  const measured = Object.values(heights);
  const minHeight = measured.length > 1 ? Math.max(...measured) : undefined;
  const level = useMemo(() => ({ minHeight, report }), [minHeight, report]);
  return (
    <LabelLevelContext.Provider value={level}>
      <View style={style} testID={testID}>
        {children}
      </View>
    </LabelLevelContext.Provider>
  );
}

function KpiCard({
  label,
  value,
  text,
  note,
  caption,
  action,
  explain: explainText,
  working,
  testID,
  groupTestID,
  stacked,
  half = false,
  styles,
}: KpiCardProps) {
  // A known figure's working replaces the free-text explanation (G15); unknown figures have none.
  const known = text !== undefined || (value !== null && value !== undefined);
  // Hidden (E12 S18): a pounds figure is read "Hidden", and its working, which opens the figures,
  // is not offered.
  const masked = useAmountsHidden() && text === undefined && value !== null && value !== undefined;
  const shownWorking = working && known && !masked ? working : null;
  const explain = shownWorking ? undefined : explainText;
  const besideLabel = shownWorking !== null || explain !== undefined;
  const figure =
    text !== undefined
      ? text
      : value === undefined
        ? null
        : value === null
          ? formatWholePounds(null)
          : masked
            ? HIDE_AMOUNTS.spoken
            : spokenPounds(value);
  const spoken = [label, figure, caption, note].filter(Boolean).join(", ");
  const level = useContext(LabelLevelContext);
  // The outer view takes the row's tallest label height; the inner one measures this label's own.
  // Stacked in a row's view (a strip that turns from one row to a column as a tablet crosses 840),
  // the two views stay, plain and unmeasured, so the label's explanation or working is the same
  // element either way and an open one stays open.
  const levelled = (node: ReactNode) =>
    level ? (
      <View
        style={stacked ? undefined : { minHeight: level.minHeight }}
        testID={stacked ? undefined : `${testID}-label-level`}
      >
        <View
          onLayout={
            stacked ? undefined : (event) => level.report(testID, event.nativeEvent.layout.height)
          }
          testID={stacked ? undefined : `${testID}-label-measure`}
        >
          {node}
        </View>
      </View>
    ) : (
      node
    );
  const labelNode = (
    <Text
      // Web's KPI label (KpiCard.styles kpiLabel): label.md in text.muted, so the figure leads and
      // the label recedes (hierarchy audit, 9 Dec 2026).
      textStyle="label.md"
      color="muted"
      // A long word in a half-width card beside its "i" steps smaller rather than breaking.
      wholeWords
      {...(besideLabel
        ? {
            accessibilityElementsHidden: true,
            importantForAccessibility: "no-hide-descendants" as const,
          }
        : {})}
    >
      {label}
    </Text>
  );
  return (
    <Card
      testID={testID}
      grain="figure"
      style={stacked ? styles.cellStacked : half ? styles.cellHalf : styles.cellInRow}
    >
      {shownWorking
        ? levelled(
            <FigureWorking working={shownWorking} testID={`${testID}-working`}>
              {labelNode}
            </FigureWorking>,
          )
        : explain
          ? levelled(
              <InfoTip term={label} body={explain} testID={`${testID}-explain`}>
                {labelNode}
              </InfoTip>,
            )
          : null}
      <View accessible accessibilityLabel={spoken} style={styles.group} testID={groupTestID}>
        {besideLabel ? null : levelled(labelNode)}
        {text !== undefined ? (
          <Text
            textStyle="numeric.kpi"
            tabular
            wholeWords
            style={styles.figureWords}
            testID={`${testID}-figure`}
          >
            {text}
          </Text>
        ) : value === undefined ? null : (
          <Money value={value} size="kpi" testID={`${testID}-figure`} />
        )}
        {caption ? (
          <Text textStyle="body.sm" color="muted" style={styles.caption}>
            {caption}
          </Text>
        ) : null}
        {note ? (
          <Text textStyle="body.sm" color="muted" testID={`${testID}-note`}>
            {note}
          </Text>
        ) : null}
      </View>
      {action}
    </Card>
  );
}

function FirstCell({
  cell,
  onAddSpending,
  testID,
  stacked,
  styles,
}: {
  cell: Exclude<HomeStripFirstCell, { kind: "unset" }>;
  onAddSpending?: () => void;
  testID: string;
  stacked: boolean;
  styles: Styles;
}) {
  const id = `${testID}-first`;
  const hidden = useAmountsHidden();
  if (cell.kind === "refused") {
    // The refusal's notice in place of the figure: never £0, never the budget prompt.
    return (
      <KpiCard
        label={hidden ? STRIP.hiddenLabel : STRIP.leftOver}
        caption={cell.notice}
        testID={id}
        groupTestID={`${testID}-refused`}
        stacked={stacked}
        styles={styles}
      />
    );
  }
  if (cell.kind === "incomeOnly") {
    return (
      <KpiCard
        label={STRIP.incomeOnly}
        value={cell.figure}
        working={cell.working}
        // Web says what the income leaves out after its link; here it is the caption.
        caption={cell.leavesOut}
        action={
          <Button
            label={STRIP.addSpendingInApp}
            variant="link"
            size="sm"
            accessibilityRole="link"
            testID={`${testID}-add-spending`}
            onPress={onAddSpending}
          />
        }
        testID={id}
        groupTestID={`${testID}-income-only`}
        stacked={stacked}
        styles={styles}
      />
    );
  }
  // A shortfall changes the label only: the figure keeps the ordinary text colour, with no icon.
  // Hidden (E12 S18, owner decision 9 Dec 2026): one neutral label, drawn, spoken and in the test
  // id, so neither the words nor the colour say whether the masked figure is below zero.
  const group = hidden ? "balance-hidden" : cell.kind === "short" ? "short" : "left-over";
  return (
    <KpiCard
      label={hidden ? STRIP.hiddenLabel : cell.kind === "short" ? STRIP.short : STRIP.leftOver}
      value={cell.figure}
      caption={cell.leavesOut ?? STRIP.leftOverCaption}
      explain={STRIP.leftOverExplain}
      working={cell.working}
      testID={id}
      groupTestID={`${testID}-${group}`}
      stacked={stacked}
      styles={styles}
    />
  );
}

function SecondCell({
  cell,
  testID,
  stacked,
  styles,
}: {
  cell: HomeStripSecondCell;
  testID: string;
  stacked: boolean;
  styles: Styles;
}) {
  if (cell.kind === "none") {
    return null;
  }
  const owed = cell.kind === "owed";
  return (
    <KpiCard
      label={owed ? STRIP.owed : STRIP.pension}
      value={cell.figure}
      working={cell.working}
      caption={owed ? STRIP.owedCaption : STRIP.pensionCaption}
      testID={`${testID}-second`}
      groupTestID={`${testID}-${cell.kind}`}
      stacked={stacked}
      styles={styles}
    />
  );
}

/**
 * Home's two supporting figures under the hero, as web's `DashboardKpiStrip`: what is left over
 * each month (or short, or the budget's income only, or a refusal's notice), then what the person
 * owes or, with no debt, their pension pots. Everything comes from the engine's `selectHomeStrip`;
 * this draws it. With no budget the strip is one prompt, which hides the second figure too (web's
 * `KpiStrip` rule). The cells stay side by side at any width and stack from 150% text. With
 * `items` on a wide page (tablet plan, piece 3) up to four figures share one row, as web's strip.
 */
export function KpiStrip({
  strip,
  items,
  emptyPrompt,
  emptyAction,
  loading = false,
  onAddBudget,
  onAddSpending,
  stackAll = false,
  testID = "kpi-strip",
}: KpiStripProps) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = stacks(theme, fontScale);
  const layout = stacked ? styles.column : styles.row;
  const { wide } = usePageLayout();

  if (!loading && items) {
    if (items.length === 0) {
      return emptyPrompt ? (
        <Card testID={`${testID}-prompt`} style={styles.prompt}>
          <Text>{emptyPrompt}</Text>
          {emptyAction ? (
            <Button
              label={emptyAction.label}
              variant="secondary"
              size="sm"
              testID={emptyAction.testID}
              onPress={emptyAction.onPress}
            />
          ) : null}
        </Card>
      ) : null;
    }
    const card = (item: KpiItem, inRow: boolean, half = false) => {
      const unknown = item.text === undefined && item.value === null;
      const action = unknown ? item.emptyAction : undefined;
      return (
        <KpiCard
          key={item.key}
          label={item.label}
          value={item.value}
          text={unknown && item.notSetLabel ? item.notSetLabel : item.text}
          note={unknown ? item.emptyNote : undefined}
          caption={item.caption}
          explain={item.explain}
          working={item.working}
          action={
            action ? (
              <Button
                label={action.label}
                variant="link"
                size="sm"
                testID={action.testID}
                onPress={action.onPress}
              />
            ) : undefined
          }
          testID={`${testID}-${item.key}`}
          groupTestID={`${testID}-${item.key}-group`}
          stacked={!inRow}
          half={half}
          styles={styles}
        />
      );
    };
    // On a wide page (tablet plan, piece 3) two to four figures sit in one row, as web's strip from
    // `sm`, `stackAll` or not; from 150% text they still stack. Otherwise two figures sit side by
    // side, a third goes full width underneath (the approved Mortgage capture, S11), four sit two by
    // two (Work log and invoicing), and with `stackAll`, one figure or 150% text every figure stacks.
    const inRow = wide && !stacked && items.length > 1 && items.length <= ONE_ROW_MOST;
    // The row and the stack are one view restyled, so a `stackAll` strip turning across 840 keeps
    // its cards and an open explanation or working ("How this is worked out") stays open. Two
    // figures keep theirs too, and four: two by two is that one row wrapping. Three without `stackAll`
    // are not kept: under 840 the first two sit in a row of their own (`-row`) inside the strip, so
    // crossing 840 moves them to another parent and draws the cards afresh; keeping them would mean
    // one wrapping row on a phone in place of the nested one, a phone change this does not make. A
    // phone crossing 150% text does the same with those three.
    const twoByTwo = !inRow && !stacked && !stackAll && items.length === 4;
    if (inRow || twoByTwo || stacked || stackAll || items.length === 1) {
      return (
        <LevelRow
          style={[inRow || twoByTwo ? styles.row : styles.column, twoByTwo ? styles.wrap : null]}
          testID={testID}
        >
          {items.map((item) => card(item, inRow || twoByTwo, twoByTwo))}
        </LevelRow>
      );
    }
    if (items.length === 2) {
      return (
        <LevelRow style={layout} testID={testID}>
          {items.map((item) => card(item, true))}
        </LevelRow>
      );
    }
    const [first, second, ...rest] = items;
    return (
      <View style={styles.column} testID={testID}>
        <LevelRow style={layout} testID={`${testID}-row`}>
          {first ? card(first, true) : null}
          {second ? card(second, true) : null}
        </LevelRow>
        {rest.map((item) => card(item, false))}
      </View>
    );
  }

  if (loading || !strip) {
    if (!loading) {
      return null;
    }
    const heights = skeletonHeights(theme, fontScale);
    // Hidden from screen readers: the hero above already says what is loading.
    return (
      <View
        style={layout}
        testID={`${testID}-loading`}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {(["first", "second"] as const).map((cell) => (
          <Card
            key={cell}
            grain="figure"
            testID={`${testID}-loading-${cell}`}
            style={stacked ? styles.cellStacked : styles.cellInRow}
          >
            <View style={styles.group}>
              {(["label", "figure", "caption"] as const).map((part) => (
                <View
                  key={part}
                  style={[styles.block, styles[`${part}Block`], { height: heights[part] }]}
                />
              ))}
            </View>
          </Card>
        ))}
      </View>
    );
  }

  if (strip.collapsed || strip.first.kind === "unset") {
    return (
      <Card testID={`${testID}-prompt`} style={styles.prompt}>
        <Text>{STRIP.prompt}</Text>
        <Button
          label={STRIP.addBudgetInApp}
          variant="link"
          size="sm"
          accessibilityRole="link"
          testID={`${testID}-add-budget`}
          onPress={onAddBudget}
        />
      </Card>
    );
  }

  return (
    <LevelRow style={layout} testID={testID}>
      <FirstCell
        cell={strip.first}
        onAddSpending={onAddSpending}
        testID={testID}
        stacked={stacked}
        styles={styles}
      />
      <SecondCell cell={strip.second} testID={testID} stacked={stacked} styles={styles} />
    </LevelRow>
  );
}
