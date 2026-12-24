import {
  coverWords,
  differenceWords,
  endBalanceWords,
  lowestBalanceWords,
  PLAN_RESULT,
  shortMonthsWords,
} from "@flump/copy/planAChange";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { breathingRoomValue, isFigureKnown } from "@flump/finance-engine/budget";
import type {
  PlanComparison as Comparison,
  PlanPeriod,
  PlanSide,
  PlanSides,
  YearPlanMonth,
} from "@flump/finance-engine/plans";
import { formatMonthYear } from "@flump/format";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useFigureWords } from "../../features/budget/plans/figureWords";
import type { FigureWords } from "../../features/budget/plans/figureWords";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText, useTextScale } from "../../theme/useTextScale";
import { Card } from "../Card/Card";
import { Icon } from "../Icon/Icon";
import { formatWholePounds, Money, spokenPounds } from "../Money/Money";
import { Pressable } from "../Pressable/Pressable";
import { ProjectionNotice } from "../ProjectionNotice/ProjectionNotice";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { useSettledAnnouncement } from "../ToolOutcome/ToolOutcome";
import { createStyles, SIDE_BASIS } from "./PlanComparison.styles";

export interface PlanComparisonProps {
  comparison: Pick<Comparison, "periods">;
  breathingRoom: PlanSides<number | null>;
  stopsIncome: boolean;
  hasLinkedLines: boolean;
  testID?: string;
}

const SIDES = [
  { key: "yours", label: PLAN_RESULT.estimate, title: PLAN_RESULT.yours },
  { key: "withPlan", label: PLAN_RESULT.illustration, title: PLAN_RESULT.withPlan },
] as const;
type SideKey = (typeof SIDES)[number]["key"];

interface Line {
  label: string;
  figures: ReadonlyArray<{ shown: string; spoken: string }>;
}

function useStyles() {
  const theme = useTheme();
  return useMemo(() => createStyles(theme), [theme]);
}

const money = (value: number | null) => ({
  shown: formatWholePounds(value),
  spoken: spokenPounds(value),
});

const masked = (words: FigureWords, figure: { shown: string; spoken: string }) => ({
  shown: words.shown(figure.shown),
  spoken: words.hidden ? words.spoken(figure.shown) : figure.spoken,
});

const same = (text: string) => ({ shown: text, spoken: text });

function sideLines(
  key: SideKey,
  sides: PlanSides<PlanSide> | null,
  breathingRoom: number | null,
  stopsIncome: boolean,
  words: FigureWords,
): Array<Line> {
  const side = sides?.[key] ?? null;
  const count = (text: string) =>
    same(words.hidden && text !== PLAN_RESULT.notSet ? HIDE_AMOUNTS.spoken : text);
  const beside = (figure: "leftOver" | "setAside") => {
    const yours = sides?.yours[figure] ?? null;
    const withPlan = sides?.withPlan[figure] ?? null;
    return key === "withPlan" && yours !== null && withPlan !== null
      ? [masked(words, same(differenceWords(yours, withPlan)))]
      : [];
  };
  const balance = side?.balance;
  return [
    {
      label: PLAN_RESULT.leftOver,
      figures: [masked(words, money(side?.leftOver ?? null)), ...beside("leftOver")],
    },
    {
      label: PLAN_RESULT.shortMonths,
      figures: [
        count(
          side && side.leftOver !== null ? shortMonthsWords(side.shortMonths) : PLAN_RESULT.notSet,
        ),
      ],
    },
    {
      label: PLAN_RESULT.setAside,
      figures: [masked(words, money(side?.setAside ?? null)), ...beside("setAside")],
    },
    {
      label: PLAN_RESULT.savingsBalance,
      figures: balance
        ? [lowestBalanceWords(balance), endBalanceWords(balance)].map((text) =>
            masked(words, same(text)),
          )
        : [same(PLAN_RESULT.notSet)],
    },
    ...(stopsIncome
      ? []
      : [
          { label: PLAN_RESULT.breathingRoom, figures: [count(breathingRoomValue(breathingRoom))] },
        ]),
  ];
}

export function PlanComparison({
  comparison,
  breathingRoom,
  stopsIncome,
  hasLinkedLines,
  testID = "plan-comparison",
}: PlanComparisonProps) {
  const styles = useStyles();
  const words = useFigureWords();
  const [next, after] = comparison.periods;
  const leftOver = masked(words, money(next.sides?.withPlan.leftOver ?? null)).spoken;
  useSettledAnnouncement(
    `${PLAN_RESULT.illustration}. ${PLAN_RESULT.withPlan}. ${PLAN_RESULT.leftOver}: ${leftOver}.`,
  );
  const covers = next.sides && [next.sides.yours.cover, next.sides.withPlan.cover];
  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {PLAN_RESULT.periods[0]}
      </Text>
      <View style={styles.sides}>
        {SIDES.map(({ key }) => (
          <Side key={key} side={key} testID={`${testID}-${key}`}>
            {sideLines(key, next.sides, breathingRoom[key], stopsIncome, words).map((line) => (
              <LineView key={line.label} line={line} />
            ))}
          </Side>
        ))}
      </View>
      <ProjectionNotice testID={`${testID}-notice`} />
      <View style={styles.basis} testID={`${testID}-basis`}>
        {[
          PLAN_RESULT.balanceBasis,
          PLAN_RESULT.childrenOut,
          ...(hasLinkedLines ? [PLAN_RESULT.linkedBasis] : []),
        ].map((line) => (
          <Text key={line} textStyle="body.sm" color="secondary">
            {line}
          </Text>
        ))}
      </View>
      {stopsIncome && covers?.every((cover) => cover !== null) ? (
        <View style={styles.sides}>
          {SIDES.map(({ key }) => {
            const cover = next.sides?.[key].cover;
            const lines = cover ? coverWords(cover) : [];
            return (
              <Side key={key} side={key} testID={`${testID}-cover-${key}`}>
                {(words.hidden ? [HIDE_AMOUNTS.spoken] : lines).map((line) => (
                  <Text key={line} tabular>
                    {line}
                  </Text>
                ))}
              </Side>
            );
          })}
        </View>
      ) : null}
      <Text accessibilityRole="header" textStyle="heading.md">
        {PLAN_RESULT.monthByMonth}
      </Text>
      <Months title={PLAN_RESULT.periods[0]} period={next} testID={`${testID}-next`} />
      <Months title={PLAN_RESULT.periods[1]} period={after} testID={`${testID}-after`} />
    </View>
  );
}

function Side({
  side,
  inMonth = false,
  children,
  testID,
}: {
  side: SideKey;
  inMonth?: boolean;
  children: ReactNode;
  testID: string;
}) {
  const styles = useStyles();
  const basis = SIDE_BASIS * Math.max(useTextScale(), 1);
  const { label, title } = side === "yours" ? SIDES[0] : SIDES[1];
  const Frame = inMonth ? View : Card;
  return (
    <Frame
      style={[styles.side, inMonth ? styles.inMonth : null, { flexBasis: basis }]}
      testID={testID}
    >
      <View style={styles.title}>
        <StatusBadge label={label} testID={`${testID}-label`} />
        <Text accessibilityRole="header" textStyle="heading.sm">
          {title}
        </Text>
      </View>
      <View style={styles.rows}>{children}</View>
    </Frame>
  );
}

function LineView({ line: { label, figures } }: { line: Line }) {
  const styles = useStyles();
  return (
    <View
      accessible
      accessibilityLabel={[label, ...figures.map(({ spoken }) => spoken)].join(", ")}
      style={styles.row}
    >
      <Text textStyle="body.sm" color="secondary">
        {label}
      </Text>
      {figures.map(({ shown }, i) => (
        <Text key={shown} textStyle={i === 0 ? "label.md" : "body.sm"} tabular>
          {shown}
        </Text>
      ))}
    </View>
  );
}

const monthName = (month: string, length: "long" | "short") =>
  formatMonthYear(`${month}-01`, { month: length });

const leftOverOf = ({ figures }: YearPlanMonth) =>
  isFigureKnown(figures) ? figures.value.leftOver : null;

function monthLines(month: YearPlanMonth, words: FigureWords): Array<Line> {
  const figures = isFigureKnown(month.figures) ? month.figures.value : null;
  return [
    { label: PLAN_RESULT.moneyIn, value: figures?.income ?? null },
    { label: PLAN_RESULT.goingOut, value: figures?.goingOut ?? null },
    { label: PLAN_RESULT.saved, value: figures?.saved ?? null },
    { label: PLAN_RESULT.leftOver, value: figures?.leftOver ?? null },
  ].map(({ label, value }) => ({ label, figures: [masked(words, money(value))] }));
}

function Months({ title, period, testID }: { title: string; period: PlanPeriod; testID: string }) {
  const styles = useStyles();
  const words = useFigureWords();
  const stacked = useLargeText();
  const [open, setOpen] = useState<string | null>(null);
  return (
    <View style={styles.period} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {title}
      </Text>
      <Card padding="none">
        <View
          accessible
          accessibilityLabel={PLAN_RESULT.leftOver}
          style={[styles.monthHead, stacked ? styles.stacked : null]}
        >
          <Text textStyle="body.sm" color="secondary" style={stacked ? null : styles.name}>
            {PLAN_RESULT.leftOver}
          </Text>
          {stacked
            ? null
            : SIDES.map(({ key, label, title: side }) => (
                <View key={key} style={styles.cell}>
                  <Text textStyle="body.sm" color="secondary" style={styles.end}>
                    {label}
                  </Text>
                  <Text textStyle="label.sm" style={styles.end}>
                    {side}
                  </Text>
                </View>
              ))}
        </View>
        {period.months.map((month) => {
          const expanded = open === month.month;
          const spoken = SIDES.map(({ key, label, title: side }) => {
            const { spoken: figure } = masked(words, money(leftOverOf(month[key])));
            return `${label}. ${side}: ${PLAN_RESULT.leftOver.toLowerCase()} ${figure}`;
          });
          return (
            <View key={month.month} style={styles.divided}>
              <Pressable
                accessibilityLabel={[monthName(month.month, "long"), ...spoken].join(". ")}
                accessibilityState={{ expanded }}
                style={[styles.month, stacked ? styles.stacked : null]}
                testID={`${testID}-${month.month}`}
                onPress={() => setOpen(expanded ? null : month.month)}
              >
                <Text textStyle="label.md" tabular style={stacked ? null : styles.name}>
                  {monthName(month.month, "short")}
                </Text>
                {SIDES.map(({ key, label, title: side }) => (
                  <View key={key} style={stacked ? null : styles.cell}>
                    {stacked ? (
                      <Text textStyle="body.sm" color="secondary">
                        {`${label}. ${side}`}
                      </Text>
                    ) : null}
                    <Money value={leftOverOf(month[key])} />
                  </View>
                ))}
                <View style={expanded ? styles.up : styles.down}>
                  <Icon name="chevron-right" size="sm" />
                </View>
              </Pressable>
              {expanded ? (
                <View
                  style={[styles.sides, styles.detail]}
                  testID={`${testID}-${month.month}-open`}
                >
                  {SIDES.map(({ key }) => (
                    <Side key={key} side={key} inMonth testID={`${testID}-${month.month}-${key}`}>
                      {monthLines(month[key], words).map((line) => (
                        <LineView key={line.label} line={line} />
                      ))}
                    </Side>
                  ))}
                </View>
              ) : null}
            </View>
          );
        })}
      </Card>
    </View>
  );
}
