import { budgetMonthLabel, categoryLabel, DATES } from "@flump/copy/budget";
import { PLAN_LINE_WORDS, PLAN_RESULT, shortMonthsWords } from "@flump/copy/planAChange";
import { PLAN_FORM_PROBLEM } from "@flump/copy/planAChangeForms";
import {
  NEXT_YEAR_PROBLEM,
  nextYearLineNote,
  PLAN_NEXT_YEAR as COPY,
} from "@flump/copy/planNextYear";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { addBudgetMonths } from "@flump/finance-engine/budget-dates";
import {
  nextYearProblems,
  nextYearRise,
  risenAmounts,
  takesRise,
} from "@flump/finance-engine/plans";
import type {
  NextYearChange,
  NextYearDraft,
  NextYearLine,
  NextYearRise,
  NextYearTotals,
  PlanSides,
} from "@flump/finance-engine/plans";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useFigureWords } from "../../features/budget/plans/figureWords";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Card } from "../Card/Card";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Money, spokenPounds } from "../Money/Money";
import { PercentInput } from "../PercentInput/PercentInput";
import { PlanChoice } from "../PlanChoice/PlanChoice";
import type { PlanFieldForm } from "../PlanMoneyField/PlanMoneyField";
import { SelectField } from "../SelectField/SelectField";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./PlanNextYear.styles";

const SAME_OR_CHANGES = [
  { value: "same", label: COPY.same },
  { value: "changes", label: COPY.changes },
] as const;

const SIDES = [
  { key: "yours", label: PLAN_RESULT.estimate, title: PLAN_RESULT.yours },
  { key: "withPlan", label: PLAN_RESULT.illustration, title: PLAN_RESULT.withPlan },
] as const;

const FIGURES = [
  ["income", COPY.moneyIn],
  ["goingOut", COPY.goingOut],
  ["saved", COPY.saved],
  ["leftOver", COPY.leftOver],
] as const;

const NOT_ANSWERED: NextYearChange = { amount: null, from: null };

const nameOf = PLAN_LINE_WORDS.lineName;

function monthsBetween(from: string, to: string): Array<string> {
  const months: Array<string> = [];
  for (let month = from; month <= to; month = addBudgetMonths(month, 1)) {
    months.push(month);
  }
  return months;
}

export interface PlanNextYearProps {
  draft: NextYearDraft;
  totals: PlanSides<NextYearTotals> | null;
  hasChanges: boolean;
  form: PlanFieldForm;
  onDraft: (draft: NextYearDraft) => void;
}

export function PlanNextYear({ draft, totals, hasChanges, form, onDraft }: PlanNextYearProps) {
  const { rows, year, changed } = draft;
  const { testID } = form;
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const words = useFigureWords();

  const sent = form.errorOf("nextYear") !== null;
  const problems = sent ? nextYearProblems(draft) : [];
  const errorOf = (key: string, field: keyof typeof NEXT_YEAR_PROBLEM) =>
    problems.some((problem) => problem.key === key && problem.field === field)
      ? NEXT_YEAR_PROBLEM[field]
      : null;

  const change = (key: string, next: NextYearChange | null) => {
    const { [key]: _was, ...others } = changed;
    onDraft({ ...draft, changed: next ? { ...others, [key]: next } : others });
  };
  const raise = (category: string, over: Partial<NextYearRise>) =>
    onDraft({
      ...draft,
      rises: { ...draft.rises, [category]: { ...nextYearRise(draft, category), ...over } },
    });

  const note = (line: string) => (
    <Text textStyle="body.sm" color="secondary" tabular accessibilityLabel={words.spoken(line)}>
      {words.shown(line)}
    </Text>
  );
  const laterNotes = ({ changes, frequency }: NextYearLine) =>
    changes.map(({ month: from, amount }) => (
      <View key={from}>{note(COPY.later(amount, frequency, from))}</View>
    ));
  const part = (id: string, title: string, children: ReactNode) => (
    <View style={styles.part} testID={`${testID}-next-${id}`}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {title}
      </Text>
      {children}
    </View>
  );
  const month = (
    id: string,
    name: string,
    error: string | null,
    value: string | null,
    { from, to }: { from: string; to: string },
    onChange: (month: string | null) => void,
  ) => (
    <FormField label={COPY.from} error={error}>
      <SelectField
        label={COPY.fieldOf(COPY.from, name)}
        options={[
          { value: "", label: DATES.chooseMonth },
          ...monthsBetween(from, to).map((one) => ({ value: one, label: budgetMonthLabel(one) })),
        ]}
        value={value ?? ""}
        onChange={(next) => onChange(next || null)}
        testID={`${testID}-next-${id}-from`}
      />
    </FormField>
  );

  const asked = (line: NextYearLine) => {
    const answer = changed[line.key];
    const name = nameOf(line);
    const hints = [
      line.joint ? COPY.jointHint : null,
      line.category === "income" ? COPY.incomeHint : null,
      line.changes.length > 0 ? COPY.replacesLater : null,
    ];
    const label = COPY.newAmount[line.frequency];
    const id = `${testID}-next-${line.key}`;
    return (
      <View key={line.key} style={styles.answer}>
        <PlanChoice
          label={COPY.sameOrChanges(name)}
          variant="segmented"
          options={SAME_OR_CHANGES}
          value={answer ? "changes" : "same"}
          onChange={(value) => change(line.key, value === "changes" ? NOT_ANSWERED : null)}
          testID={id}
        />
        {note(line.amount === null ? COPY.notSet : COPY.now(line.amount, line.frequency))}
        {laterNotes(line)}
        {answer ? (
          <>
            <FormField
              label={label}
              hint={hints.filter(Boolean).join(" ") || undefined}
              error={errorOf(line.key, "amount")}
            >
              <CurrencyInput
                value={answer.amount}
                onValueChange={(amount) => change(line.key, { ...answer, amount })}
                accessibilityLabel={COPY.fieldOf(label, name)}
                testID={`${id}-amount`}
              />
            </FormField>
            {month(line.key, name, errorOf(line.key, "from"), answer.from, line, (from) =>
              change(line.key, { ...answer, from }),
            )}
          </>
        ) : null}
      </View>
    );
  };

  const group = ({ category, lines }: NextYearDraft["rows"]["groups"][number], index: number) => {
    const rise = nextYearRise(draft, category);
    const id = `${testID}-next-group-${index}`;
    const name = categoryLabel(category);
    return (
      <View key={category} style={styles.answer}>
        <Text accessibilityRole="header" textStyle="label.md">
          {name}
        </Text>
        <FormField label={COPY.percent} error={errorOf(category, "percent")}>
          <PercentInput
            value={rise.percent}
            onValueChange={(percent, text) =>
              raise(category, { percent, isUnread: percent === null && text.trim() !== "" })
            }
            accessibilityLabel={COPY.fieldOf(COPY.percent, name)}
            testID={`${id}-percent`}
          />
        </FormField>
        {month(`group-${index}`, name, errorOf(category, "from"), rise.from, year, (from) =>
          raise(category, { from }),
        )}
        <FormField
          label={COPY.whichLines}
          error={errorOf(category, "picked") ?? errorOf(category, "noLine")}
        >
          <View>
            {lines.map((line) => {
              const can = takesRise(line, rise.from);
              const hint = nextYearLineNote(line, risenAmounts(line, rise), can);
              return (
                <TickBox
                  key={line.key}
                  label={nameOf(line)}
                  hint={words.shown(hint)}
                  accessibilityHint={words.spoken(hint)}
                  disabled={!can}
                  checked={can && rise.picked.includes(line.key)}
                  onChange={(next) =>
                    raise(category, {
                      picked: next
                        ? [...rise.picked, line.key]
                        : rise.picked.filter((key) => key !== line.key),
                    })
                  }
                  testID={`${testID}-next-${line.key}`}
                />
              );
            })}
          </View>
        </FormField>
      </View>
    );
  };

  const isEmpty = [
    rows.income,
    rows.housing,
    rows.groups,
    rows.renewals,
    rows.oneOffs,
    rows.planned,
  ].every((rowsOfPart) => rowsOfPart.length === 0);
  const nothing = form.errorOf("nextYearNothing");

  return (
    <>
      {note(COPY.years(year))}
      {nothing ? (
        <InlineAlert
          haptic={false}
          message={PLAN_FORM_PROBLEM.nextYearNothing}
          testID={`${testID}-nextYearNothing`}
        />
      ) : null}
      {isEmpty ? (
        <InlineAlert
          tone="info"
          haptic={false}
          message={COPY.empty}
          testID={`${testID}-next-empty`}
        />
      ) : null}
      {rows.income.length > 0 ? part("income", COPY.income, rows.income.map(asked)) : null}
      {rows.housing.length > 0 ? part("housing", COPY.housing, rows.housing.map(asked)) : null}
      {rows.groups.length > 0 ? part("groups", COPY.groups, rows.groups.map(group)) : null}
      {rows.renewals.length > 0
        ? part(
            "renewals",
            COPY.renewals,
            rows.renewals.map((line) => {
              const label = COPY.renewalNext(nameOf(line));
              return (
                <View key={line.key} style={styles.answer}>
                  {note(
                    `${COPY.billDue(nameOf(line), line.due)}. ${
                      line.amount === null ? COPY.notSet : COPY.renewalNow(line.amount)
                    }`,
                  )}
                  {laterNotes(line)}
                  <FormField
                    label={label}
                    hint={[
                      line.joint ? COPY.jointHint : null,
                      line.changes.length > 0 ? COPY.replacesLaterBill : null,
                      COPY.renewalHint,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    error={errorOf(line.key, "amount")}
                  >
                    <CurrencyInput
                      value={changed[line.key]?.amount ?? null}
                      onValueChange={(amount, text) =>
                        change(
                          line.key,
                          amount === null && text.trim() === "" ? null : { amount, from: null },
                        )
                      }
                      accessibilityLabel={label}
                      testID={`${testID}-next-${line.key}`}
                    />
                  </FormField>
                </View>
              );
            }),
          )
        : null}
      {rows.oneOffs.length > 0
        ? part(
            "one-offs",
            COPY.oneOffs,
            rows.oneOffs.map((cost) => {
              const hint = COPY.oneOff(nameOf(cost), cost.amount, cost.was);
              return (
                <TickBox
                  key={cost.key}
                  label={COPY.oneOffAgain(nameOf(cost), cost.next)}
                  hint={words.shown(hint)}
                  accessibilityHint={words.spoken(hint)}
                  checked={draft.again.includes(cost.key)}
                  onChange={(next) =>
                    onDraft({
                      ...draft,
                      again: next
                        ? [...draft.again, cost.key]
                        : draft.again.filter((key) => key !== cost.key),
                    })
                  }
                  testID={`${testID}-next-again-${cost.key}`}
                />
              );
            }),
          )
        : null}
      {rows.ending.length > 0
        ? part(
            "ending",
            COPY.ending,
            <>
              {note(COPY.endingHint)}
              {rows.ending.map((line) => (
                <Text key={line.key}>{COPY.ends(nameOf(line), line.month)}</Text>
              ))}
            </>,
          )
        : null}
      {rows.planned.map((line) => (
        <Text key={line.key} textStyle="body.sm" color="secondary">
          {COPY.planned(nameOf(line))}
        </Text>
      ))}
      {note(COPY.leftOut)}
      {hasChanges
        ? part("totals", COPY.totals(year), <Totals totals={totals} testID={`${testID}-next`} />)
        : null}
    </>
  );
}

function Totals({ totals, testID }: { totals: PlanSides<NextYearTotals> | null; testID: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const { hidden } = useFigureWords();
  if (totals === null) {
    return <Text color="secondary">{COPY.noTotals}</Text>;
  }
  const row = (key: string, label: string, spoken: string, figure: ReactNode) => (
    <View
      key={key}
      accessible
      accessibilityLabel={`${label}, ${hidden ? HIDE_AMOUNTS.spoken : spoken}`}
      style={[styles.row, stacked ? styles.stacked : null]}
    >
      <Text style={stacked ? null : styles.name}>{label}</Text>
      {figure}
    </View>
  );
  return SIDES.map(({ key, label, title }) => {
    const side = totals[key];
    const short = shortMonthsWords(side.shortMonths);
    return (
      <Card key={key} style={styles.side} testID={`${testID}-${key}`}>
        <View style={styles.title}>
          <StatusBadge label={label} />
          <Text accessibilityRole="header" textStyle="label.md">
            {title}
          </Text>
        </View>
        {FIGURES.map(([figure, name]) =>
          row(figure, name, spokenPounds(side[figure]), <Money value={side[figure]} />),
        )}
        {row(
          "shortMonths",
          COPY.shortMonths,
          short,
          <Text tabular>{hidden ? HIDE_AMOUNTS.mask : short}</Text>,
        )}
      </Card>
    );
  });
}
