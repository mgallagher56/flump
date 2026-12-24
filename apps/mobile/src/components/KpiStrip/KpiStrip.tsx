import { spokenPounds } from "@flump/copy/home";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import type { FigureWorking as FigureWorkingModel } from "@flump/finance-engine/accounts";
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { useWindowDimensions, View } from "react-native";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { workingTip } from "../FigureWorking/FigureWorking";
import { useInfoTip } from "../InfoTip/InfoTip";
import { cornerRoom } from "../InfoTip/InfoTip.styles";
import { Money } from "../Money/Money";
import { formatWholePounds } from "../Money/Money";
import { Text } from "../Text/Text";
import { createStyles, stacks } from "./KpiStrip.styles";

/** One action under a card or the strip's prompt (a link or a button). */
interface KpiAction {
  label: string;
  onPress: () => void;
  testID?: string;
}

/**
 * One figure (the Budget tab's money in and going out, S10; the Debt and Mortgage screens'
 * figures, S11).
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
  /** Plain-English explanation behind an `InfoTip` in the card's corner, as web's `KpiCard`. */
  explain?: string;
  /** The engine's working for a calculated figure (G15): its button in the corner, over `explain`. */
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
  /** The cards, in order. With `emptyPrompt` and none, the one prompt stands in for them. */
  items: ReadonlyArray<KpiItem>;
  /** One sentence in place of the cards, when both figures are unknown (web's rule). */
  emptyPrompt?: string;
  /** With `emptyPrompt`: its one button (the Debt screen's "Add a rate", S11). */
  emptyAction?: KpiAction;
  /**
   * Every figure on its own line at any text size, as web's strip of four stacks on a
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
  /** Pounds; null is unknown ("Not set"). */
  value: number | null;
  /** A figure already in words, shown and read in place of pounds. */
  text?: string;
  /** Under an unknown figure: why it is left out. */
  note?: string;
  /** The line under the figure, when there is one. */
  caption?: string | null;
  /** Its own control under the group. */
  action?: ReactNode;
  /** Plain-English explanation shown via an `InfoTip` toggle in the corner. */
  explain?: string;
  /** The figure's working (G15), in place of `explain`: "How this is worked out". */
  working?: FigureWorkingModel | null;
  testID: string;
  /** The group's test id. */
  groupTestID: string;
  stacked: boolean;
  /** Two by two: half the strip's width, so the row wraps after two. */
  half?: boolean;
  styles: Styles;
}

/**
 * One KPI card (W1 spec 2.2): the figure card with the fainter figure grain, its label and foot
 * in `text.muted` (5.2:1 over the figure grain in Midnight) (lifted in Midnight, ruling 5). The label, the figure and its caption
 * are read out as one item ("Money in each month,
 * £2,085, After tax"). A link stays its own control under the group; an info button
 * sits in the card's top right corner, as on web.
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
  const theme = useTheme();
  const textScale = useTextScale();
  // A known figure's working replaces the free-text explanation (G15); unknown figures have none.
  const known = text !== undefined || value !== null;
  // Hidden (E12 S18): a pounds figure is read "Hidden", and its working, which opens the figures,
  // is not offered.
  const masked = useAmountsHidden() && text === undefined && value !== null;
  const shownWorking = working && known && !masked ? working : null;
  const explain = shownWorking ? undefined : explainText;
  const tip = shownWorking
    ? workingTip(shownWorking)
    : explain
      ? { term: label, body: explain, stamp: true }
      : null;
  const explained = useInfoTip({
    ...(tip ?? { term: label, body: "" }),
    offered: tip !== null,
    corner: {
      pad: theme.spacing["density.cardPad"],
      line: theme.textStyles["label.md"].lineHeight,
    },
    testID: `${testID}-${shownWorking ? "working" : "explain"}`,
  });
  const figure =
    text !== undefined
      ? text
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
      style={{ paddingRight: cornerRoom(theme, textScale, tip ? 1 : 0) }}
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
      <View accessible accessibilityLabel={spoken} style={styles.group} testID={groupTestID}>
        {levelled(labelNode)}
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
        ) : (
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
      {explained.panel}
      {action}
      {explained.row}
    </Card>
  );
}

/**
 * A page's supporting figures. Two sit side by side at any width and stack from 150% text; on a wide
 * page (tablet plan, piece 3) up to four share one row, as web's strip.
 */
export function KpiStrip({
  items,
  emptyPrompt,
  emptyAction,
  stackAll = false,
  testID = "kpi-strip",
}: KpiStripProps) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = stacks(theme, fontScale);
  const layout = stacked ? styles.column : styles.row;
  const { wide } = usePageLayout();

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
