import { budgetMonthLabel } from "@flump/copy/budget";
import { categoryLabel } from "@flump/copy/budgetShared";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import {
  landsText,
  monthResult,
  notSetText,
  shortMonthText,
  YEAR_PLAN,
  yearPlanDigits,
  yearPlanMoney,
} from "@flump/copy/yearPlan";
import { isFigureKnown } from "@flump/finance-engine/budget";
import type { YearPlan, YearPlanLineKind, YearPlanMonth } from "@flump/finance-engine/budget";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Card } from "../Card/Card";
import { PlanLine } from "../PlanLine/PlanLine";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import { createStyles } from "./YearPlanMonths.styles";

export interface YearPlanMonthsProps {
  plan: YearPlan;
  initiallyOpen?: string;
  testID?: string;
}

const KINDS: ReadonlyArray<{
  kind: YearPlanLineKind;
  title: string;
  total: "income" | "goingOut" | "saved";
}> = [
  { kind: "in", title: YEAR_PLAN.moneyIn, total: "income" },
  { kind: "out", title: YEAR_PLAN.goingOut, total: "goingOut" },
  { kind: "saved", title: YEAR_PLAN.saved, total: "saved" },
];

const leftOverOf = ({ figures }: YearPlanMonth) =>
  isFigureKnown(figures) ? figures.value.leftOver : null;

function Detail({
  month,
  digits,
  notSet,
}: {
  month: YearPlanMonth;
  digits: 0 | 2;
  notSet: ReadonlyArray<string>;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const hidden = useAmountsHidden();
  const figures = isFigureKnown(month.figures) ? month.figures.value : null;
  const groups = KINDS.map((group) => ({
    ...group,
    lines: month.lines.filter((line) => line.kind === group.kind),
  })).filter(({ lines }) => lines.length > 0);
  return (
    <View style={styles.detail} testID={`year-plan-detail-${month.month}`}>
      {month.short && !hidden ? (
        <View style={styles.group}>
          <Text textStyle="label.md">{YEAR_PLAN.shortFrom}</Text>
          {shortMonthText(month.short, digits).map((sentence) => (
            <Text key={sentence} color="secondary">
              {sentence}
            </Text>
          ))}
        </View>
      ) : null}
      {figures ? null : <Text color="secondary">{notSetText(notSet)}</Text>}
      {figures && groups.length === 0 ? <Text color="secondary">{YEAR_PLAN.noLines}</Text> : null}
      {groups.map(({ kind, title, total, lines }) => (
        <View key={kind} style={styles.group}>
          <PlanLine label={title} figure={yearPlanMoney(figures?.[total] ?? 0, digits)} strong />
          {lines.map((line) => (
            <View key={line.id} style={styles.divided}>
              <PlanLine
                label={line.name}
                figure={yearPlanMoney(line.amount, digits)}
                note={kind === "out" ? categoryLabel(line.category) : undefined}
              />
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Left over to the right of the middle, short to the left, against the plan's largest. */
function LeftOverBar({ leftOver, largest }: { leftOver: number; largest: number }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const width = `${largest === 0 ? 0 : (Math.abs(leftOver) / largest) * 100}%` as const;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.bar}
      testID="year-plan-bar"
    >
      <View style={[styles.half, styles.shortHalf]}>
        {leftOver < 0 ? <View style={[styles.short, { width }]} /> : null}
      </View>
      <View style={styles.middle} />
      <View style={styles.half}>
        {leftOver > 0 ? <View style={[styles.leftOver, { width }]} /> : null}
      </View>
    </View>
  );
}

/** A row a month, each opening to the entries behind it. */
export function YearPlanMonths({
  plan,
  initiallyOpen,
  testID = "year-plan-months",
}: YearPlanMonthsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [open, setOpen] = useState<string | null>(initiallyOpen ?? null);
  const stacked = useLargeText();
  const hidden = useAmountsHidden();
  const digits = yearPlanDigits(plan);
  const largest = Math.max(...plan.months.map((month) => Math.abs(leftOverOf(month) ?? 0)));
  return (
    <Card padding="none" testID={testID}>
      {plan.months.map((month, i) => {
        const isOpen = open === month.month;
        const leftOver = leftOverOf(month);
        const masked = hidden && leftOver !== null;
        const name = budgetMonthLabel(month.month);
        const result = masked ? HIDE_AMOUNTS.mask : monthResult(month, digits);
        const lands = hidden ? "" : landsText(month.lines, digits);
        const notes = [
          month.timing === "past" ? YEAR_PLAN.past : "",
          month.timing === "current" ? YEAR_PLAN.thisMonth : "",
          month.timing === "past" ? "" : lands,
        ].filter(Boolean);
        const color = month.timing === "past" ? "secondary" : "primary";
        return (
          <View key={month.month} style={i > 0 ? styles.divided : null}>
            <Pressable
              accessibilityLabel={[name, masked ? HIDE_AMOUNTS.spoken : result, ...notes].join(
                ", ",
              )}
              accessibilityState={{ expanded: isOpen }}
              onPress={() => setOpen(isOpen ? null : month.month)}
              style={[styles.head, isOpen ? styles.headOpen : null]}
              testID={`year-plan-month-${month.month}`}
            >
              <View style={[styles.line, stacked ? styles.lineStacked : null]}>
                <Text wholeWords color={color} style={stacked ? null : styles.name}>
                  {name.slice(0, -5)}
                </Text>
                {stacked || hidden || leftOver === null ? null : (
                  <LeftOverBar largest={largest} leftOver={leftOver} />
                )}
                <Text
                  color={color}
                  tabular
                  textStyle="body.sm"
                  style={[
                    stacked ? null : styles.result,
                    month.short && !hidden ? styles.strong : null,
                  ]}
                >
                  {result}
                </Text>
              </View>
              {notes.length > 0 ? (
                <Text textStyle="body.sm" color="secondary" tabular>
                  {notes.join(". ")}
                </Text>
              ) : null}
            </Pressable>
            {isOpen ? <Detail month={month} digits={digits} notSet={plan.notSet} /> : null}
          </View>
        );
      })}
    </Card>
  );
}
