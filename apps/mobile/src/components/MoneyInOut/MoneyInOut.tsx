import { categoryLabel } from "@flump/copy/budgetShared";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import {
  barText,
  largestText,
  lineDatesText,
  MONEY_IN_OUT,
  notSetText,
  shareText,
  YEAR_PLAN,
  yearPlanDigits,
  yearPlanMoney,
} from "@flump/copy/yearPlan";
import { isFigureKnown, selectMoneyInOut } from "@flump/finance-engine/budget";
import type { MoneyInOutBar, YearPlan, YearPlanLine } from "@flump/finance-engine/budget";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Card } from "../Card/Card";
import { Icon } from "../Icon/Icon";
import { PlanLine } from "../PlanLine/PlanLine";
import { Pressable } from "../Pressable/Pressable";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Text } from "../Text/Text";
import { createStyles } from "./MoneyInOut.styles";

export interface MoneyInOutProps {
  plan: YearPlan;
}

type Part = "income" | "goingOut" | "saved" | "leftOver";

const PART_NAMES: Record<Part, string> = {
  income: YEAR_PLAN.moneyIn,
  goingOut: YEAR_PLAN.goingOut,
  saved: YEAR_PLAN.saved,
  leftOver: YEAR_PLAN.leftOver,
};

function Bar({ bar, spoken }: { bar: MoneyInOutBar; spoken: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const rows: Array<Array<{ part: Part; width: number }>> =
    bar.kind === "parts"
      ? [
          [
            { part: "goingOut", width: bar.goingOut },
            { part: "saved", width: bar.saved },
            { part: "leftOver", width: bar.leftOver },
          ],
        ]
      : [[{ part: "income", width: bar.income }], [{ part: "goingOut", width: bar.out }]];
  const drawn = rows.map((row) => row.filter(({ width }) => width > 0));
  return (
    <View
      accessible
      accessibilityLabel={spoken}
      accessibilityRole="image"
      style={styles.stack}
      testID="money-in-out-bar"
    >
      <View style={styles.bars}>
        {drawn.map((row) => (
          <View key={row[0]?.part ?? "none"} style={styles.bar}>
            {row.map(({ part, width }) => (
              <View key={part} style={[styles[part], { flexGrow: width }]} />
            ))}
            <View
              style={[
                styles.rest,
                { flexGrow: 1 - row.reduce((sum, { width }) => sum + width, 0) },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        {drawn.flat().map(({ part }) => (
          <View key={part} style={styles.legendItem}>
            <View style={[styles.swatch, styles[part]]} />
            <Text textStyle="body.sm" color="secondary">
              {bar.kind === "against" && part === "goingOut"
                ? MONEY_IN_OUT.againstOut
                : PART_NAMES[part]}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

interface TotalProps {
  id: string;
  name: string;
  total: string;
  /** "42%" of what goes out. */
  share?: string;
  lines?: ReadonlyArray<YearPlanLine>;
  digits: 0 | 2;
  strong?: boolean;
}

/** A total that opens the entries behind it, or a plain line when it has none. */
function Total({ id, name, total, share, lines = [], digits, strong }: TotalProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const hidden = useAmountsHidden();
  const [open, setOpen] = useState(false);
  const note = share && !hidden ? shareText(share) : undefined;
  if (lines.length === 0) {
    return <PlanLine label={name} figure={total} strong={strong} testID={`money-in-out-${id}`} />;
  }
  return (
    <View>
      <Pressable
        accessibilityLabel={[name, hidden ? HIDE_AMOUNTS.spoken : total, note]
          .filter(Boolean)
          .join(", ")}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.opener}
        testID={`money-in-out-${id}`}
      >
        <PlanLine
          inControl
          label={name}
          figure={total}
          note={note}
          strong={strong}
          end={
            <View style={open ? styles.up : styles.down}>
              <Icon name="chevron-right" size="sm" />
            </View>
          }
        />
      </Pressable>
      {open ? (
        <View style={styles.lines} testID={`money-in-out-${id}-lines`}>
          {lines.map((line) => (
            <View key={line.id} style={styles.divided}>
              <PlanLine
                label={line.name}
                figure={yearPlanMoney(line.amount, digits)}
                note={lineDatesText(line)}
              />
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** The plan's months as one set of totals, by the groups Budget uses. */
export function MoneyInOut({ plan }: MoneyInOutProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const hidden = useAmountsHidden();
  const year = selectMoneyInOut(plan);
  const digits = yearPlanDigits(plan);
  const money = (value: number) => yearPlanMoney(value, digits);
  const value = isFigureKnown(year) ? year.value : null;
  const leftOver = value?.leftOver ?? null;
  const totals: Array<Omit<TotalProps, "digits">> = value
    ? [
        {
          id: "in",
          name: YEAR_PLAN.moneyIn,
          total: money(value.income),
          lines: value.incomeLines,
          strong: true,
        },
        ...value.groups.map((group) => ({
          id: group.category,
          name: categoryLabel(group.category),
          total: money(group.total),
          share: group.share?.label,
          lines: group.lines,
        })),
        { id: "out", name: YEAR_PLAN.goingOut, total: money(value.goingOut), strong: true },
        {
          id: "saved",
          name: YEAR_PLAN.saved,
          total: money(value.saved),
          lines: value.savedLines,
          strong: true,
        },
        {
          id: "left-over",
          // Hidden, the name must not say which way the year went.
          name: !hidden && (leftOver ?? 0) < 0 ? MONEY_IN_OUT.short : YEAR_PLAN.leftOver,
          total: leftOver === null ? YEAR_PLAN.notSet : money(Math.abs(leftOver)),
          strong: true,
        },
      ]
    : [];
  return (
    <View style={styles.base} testID="money-in-out">
      <SectionHeader
        title={MONEY_IN_OUT.title}
        description={MONEY_IN_OUT.description}
        tile={{ name: "wallet", tone: "rose" }}
      />
      <Card>
        {value ? (
          <View style={styles.stack}>
            {value.bar && !hidden ? <Bar bar={value.bar} spoken={barText(value, digits)} /> : null}
            <View>
              {totals.map((total, i) => (
                <View key={total.id} style={i > 0 ? styles.divided : null}>
                  <Total {...total} digits={digits} />
                </View>
              ))}
            </View>
            {value.largest && !hidden ? (
              <Text textStyle="body.sm" color="secondary" tabular>
                {largestText(value.largest, digits)}
              </Text>
            ) : null}
          </View>
        ) : (
          <Text color="secondary">{notSetText(plan.notSet)}</Text>
        )}
      </Card>
    </View>
  );
}
