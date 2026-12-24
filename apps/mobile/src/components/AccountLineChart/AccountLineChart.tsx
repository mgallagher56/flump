import { ACCOUNT_LINES, accountLineWords } from "@flump/copy/accountLines";
import type { AccountLineAmount } from "@flump/copy/accountLines";
import { SHOW_DATA } from "@flump/copy/accounts";
import type { AccountLine, AccountLines, HomeCardLineKey } from "@flump/finance-engine/accounts";
import { useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { Card } from "../Card/Card";
import { SAID_BY_CHART } from "../ChartFigure/ChartFigure";
import { chartHeight } from "../ChartFigure/ChartFigure.styles";
import { figureSize } from "../ChartScale/ChartScale.styles";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../DataList/DataList";
import { TONE_INK } from "../IconTile/IconTile.styles";
import { OptionList } from "../OptionList/OptionList";
import { ProjectionNotice } from "../ProjectionNotice/ProjectionNotice";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Text } from "../Text/Text";
import {
  AMOUNT_GAP,
  BLEED,
  createStyles,
  DOTS,
  DOTTED,
  labelLeft,
  labelsThatFit,
  LINE,
  TICK,
} from "./AccountLineChart.styles";

const TONE = {
  mortgage: "teal",
  savings: "sage",
  debt: "apricot",
  pension: "sky",
} as const satisfies Record<HomeCardLineKey, string>;

const RANGES = [
  { value: "year", label: ACCOUNT_LINES.year },
  { value: "all", label: ACCOUNT_LINES.all },
] as const;

const MANY_MONTHS = 24;

const anchorAt = (x: number) => (x === 0 ? "start" : x === 1 ? "end" : "middle");

export interface AccountLineChartProps {
  domain: HomeCardLineKey;
  /** The engine's `selectAccountLines`. */
  lines: AccountLines;
  /** One more line under the chart: what the page counts and this does not. */
  note?: string | null;
  testID?: string;
}

interface PlotProps {
  domain: HomeCardLineKey;
  line: AccountLine;
  words: ReturnType<typeof accountLineWords>;
  testID: string;
}

function LinePlot({ domain, line, words, testID }: PlotProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const textScale = useTextScale();
  const [width, setWidth] = useState(0);
  const height = chartHeight(width);
  const ink = theme.colors[TONE_INK[TONE[domain]]];
  const { recorded, carried } = line;
  const ahead = line.estimate ?? [];
  const now = recorded.length - 1;
  const sizeOf = ({ text }: { text: string }) => figureSize(theme, "label.sm", text, textScale);
  const widthOf = (label: { text: string }) => sizeOf(label).width;
  const lineHeight = sizeOf({ text: "" }).height;
  const months = labelsThatFit(
    words.months.map((month) => ({ ...month, anchor: anchorAt(month.x) })),
    width,
    widthOf,
  );
  const across = (x: number) => x * width;
  const down = (y: number) => (1 - y) * height;
  const topOf = ({ y, side }: AccountLineAmount) =>
    down(y) + (side === "above" ? -AMOUNT_GAP - lineHeight : AMOUNT_GAP);
  const amounts = labelsThatFit(words.amounts, width, widthOf, { topOf, height: lineHeight });
  const roomAbove = Math.max(DOTS.now, ...amounts.map((a) => -topOf(a)));
  const roomBelow = Math.max(DOTS.now, ...amounts.map((a) => topOf(a) + lineHeight - height));
  const at = (points: ReadonlyArray<{ x: number; y: number }>) =>
    points.map(({ x, y }) => `${across(x)},${down(y)}`).join(" ");
  return (
    <View style={styles.panel} testID={`${testID}-panel`}>
      <View style={[styles.tint, { backgroundColor: ink }]} />
      <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
        {width > 0 ? (
          <>
            <View
              style={{ height, marginTop: roomAbove, marginBottom: roomBelow }}
              testID={`${testID}-plot`}
            >
              <Svg
                width={width + BLEED * 2}
                height={height + BLEED * 2}
                viewBox={`${-BLEED} ${-BLEED} ${width + BLEED * 2} ${height + BLEED * 2}`}
                style={styles.drawing}
              >
                {ahead.length > 1 ? (
                  <Polyline
                    testID={`${testID}-estimate`}
                    points={at(ahead)}
                    fill="none"
                    stroke={ink}
                    strokeWidth={LINE}
                    strokeLinecap="round"
                    strokeDasharray={DOTTED}
                  />
                ) : null}
                {recorded.length > 1 ? (
                  <Polyline
                    testID={`${testID}-recorded`}
                    points={at(recorded)}
                    fill="none"
                    stroke={ink}
                    strokeWidth={LINE}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : null}
                {recorded.map(({ month, x, y }, i) =>
                  i !== now && carried[i] ? null : (
                    <Circle
                      key={month}
                      testID={`${testID}-dot-${month}`}
                      cx={across(x)}
                      cy={down(y)}
                      r={
                        i === now
                          ? DOTS.now
                          : recorded.length > MANY_MONTHS
                            ? DOTS.crowded
                            : DOTS.month
                      }
                      fill={carried[i] ? theme.colors["surface.card"] : ink}
                      stroke={ink}
                      strokeWidth={2}
                    />
                  ),
                )}
              </Svg>
              {amounts.map((amount) => (
                <View
                  key={amount.x}
                  style={[
                    styles.label,
                    amount.anchor === "end"
                      ? { right: width - across(amount.x) }
                      : { left: labelLeft(amount, width, widthOf(amount)) },
                    { top: topOf(amount) },
                  ]}
                  testID={`${testID}-amount-${amount.x}`}
                >
                  <Text
                    textStyle="label.sm"
                    color={amount.now ? "primary" : "secondary"}
                    tabular
                    lineClamp={1}
                  >
                    {amount.text}
                  </Text>
                </View>
              ))}
            </View>
            <View
              style={[styles.axis, { height: TICK + theme.spacing["1"] + lineHeight }]}
              testID={`${testID}-months`}
            >
              <Svg width={width} height={TICK} opacity={0.5}>
                <Line x1={0} x2={width} y1={0.5} y2={0.5} stroke={ink} />
                {months.map(({ x }) => (
                  <Line
                    key={x}
                    x1={across(x)}
                    x2={across(x)}
                    y1={0}
                    y2={TICK}
                    stroke={ink}
                    strokeWidth={x === 0 || x === 1 ? 2 : 1}
                  />
                ))}
              </Svg>
              {months.map((month) => (
                <View
                  key={month.x}
                  style={[
                    styles.label,
                    month.anchor === "end"
                      ? { right: 0 }
                      : month.anchor === "start"
                        ? { left: 0 }
                        : {
                            left: labelLeft(month, width, widthOf(month)),
                            width: widthOf(month),
                            alignItems: "center",
                          },
                    { top: TICK + theme.spacing["1"] },
                  ]}
                >
                  <Text textStyle="label.sm" color="secondary" tabular lineClamp={1}>
                    {month.text}
                  </Text>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </View>
    </View>
  );
}

function LineKey({ domain }: { domain: HomeCardLineKey }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const ink = theme.colors[TONE_INK[TONE[domain]]];
  return (
    <View {...SAID_BY_CHART} style={styles.key}>
      {[ACCOUNT_LINES.recorded, ACCOUNT_LINES.estimate].map((label) => (
        <View key={label} style={styles.keyItem}>
          <Svg width={24} height={LINE * 2}>
            <Line
              x1={LINE}
              x2={24 - LINE}
              y1={LINE}
              y2={LINE}
              stroke={ink}
              strokeWidth={LINE}
              strokeLinecap="round"
              strokeDasharray={label === ACCOUNT_LINES.estimate ? DOTTED : undefined}
            />
          </Svg>
          <Text textStyle="body.sm" color="secondary">
            {label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/**
 * Web's `AccountLineChart`: a page's balance over time, recorded then estimated, under its main
 * figures. The drawing is one image to a screen reader, and "Show data" lists every month.
 */
export function AccountLineChart({
  domain,
  lines,
  note = null,
  testID = `${domain}-over-time`,
}: AccountLineChartProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [range, setRange] = useState<"year" | "all">("year");
  const line = (range === "all" && lines.all) || lines.year;
  const words = accountLineWords(domain, line);
  const notes = note ? [...words.notes, note] : words.notes;
  const heading = ACCOUNT_LINES.title[domain];
  const hasHistory = line.recorded.length > 1;
  const hasEstimate = words.estimate !== null;
  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader
        title={heading}
        description={
          hasHistory
            ? hasEstimate
              ? ACCOUNT_LINES.withEstimate
              : ACCOUNT_LINES.recordedOnly
            : ACCOUNT_LINES.estimateOnly
        }
        tile={{ name: "chart-line", tone: TONE[domain] }}
      />
      {lines.all ? (
        <OptionList
          label={ACCOUNT_LINES.range}
          labelHidden
          options={RANGES}
          value={range}
          onChange={setRange}
          variant="segmented"
          testID={`${testID}-range`}
        />
      ) : null}
      <Card>
        <View style={styles.figure}>
          <View
            accessible
            accessibilityRole="image"
            accessibilityLabel={`${heading}. ${words.title}. ${words.summary}${words.estimate ? ` ${words.estimate}` : ""}`}
            style={styles.figure}
            testID={`${testID}-chart`}
          >
            <View {...SAID_BY_CHART} style={styles.words}>
              <Text textStyle="heading.sm" tabular testID={`${testID}-title`}>
                {words.title}
              </Text>
              <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-words`}>
                {words.estimate ?? words.summary}
              </Text>
            </View>
            <View {...SAID_BY_CHART}>
              <LinePlot domain={domain} line={line} words={words} testID={testID} />
            </View>
            {hasHistory && hasEstimate ? <LineKey domain={domain} /> : null}
          </View>
          {notes.length > 0 ? (
            <View style={styles.words}>
              {notes.map((note) => (
                <Text key={note} textStyle="body.sm" color="secondary" tabular>
                  {note}
                </Text>
              ))}
            </View>
          ) : null}
          <CollapsibleDrawer
            label={SHOW_DATA.show}
            openLabel={SHOW_DATA.hide}
            testID={`${testID}-data`}
          >
            <DataList
              caption={heading}
              rows={words.rows.map(({ key, month, amount, kind }) => ({
                id: key,
                label: month,
                figure: amount,
                note: kind,
              }))}
              testID={`${testID}-rows`}
            />
          </CollapsibleDrawer>
          {hasEstimate ? <ProjectionNotice testID={`${testID}-notice`} /> : null}
        </View>
      </Card>
    </View>
  );
}
