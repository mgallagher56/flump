import { budgetMonthLabel, DATES } from "@flump/copy/budget";
import { ZONE } from "@flump/copy/pay";
import { PLAN_RESULT } from "@flump/copy/planAChange";
import {
  PLAN_FORM_PROBLEM,
  PLAN_SELF_EMPLOYED as COPY,
  selfEmployedAssumptions,
  selfEmployedRates,
  selfEmployedPayments,
} from "@flump/copy/planAChangeForms";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import {
  asksLaterJobPay,
  lastPlanMonth,
  profitMonths,
  selfEmployedEstimate,
  selfEmployedNotes,
  selfEmployedRefusal,
  withWorkMonth,
} from "@flump/finance-engine/plans";
import type {
  PickedLine,
  SelfEmployedDraft,
  SelfEmployedEstimate,
  SelfEmployedYear,
} from "@flump/finance-engine/plans";
import { useMemo } from "react";
import { View } from "react-native";
import { useFigureWords } from "../../features/budget/plans/figureWords";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { BudgetMonthField } from "../BudgetMonthField/BudgetMonthField";
import { Card } from "../Card/Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Money, spokenPounds } from "../Money/Money";
import { PlanChoice } from "../PlanChoice/PlanChoice";
import { PlanLineChoices } from "../PlanLineChoices/PlanLineChoices";
import { PlanMoneyField } from "../PlanMoneyField/PlanMoneyField";
import type { PlanFieldForm } from "../PlanMoneyField/PlanMoneyField";
import { ProjectionNotice } from "../ProjectionNotice/ProjectionNotice";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { createStyles } from "./PlanSelfEmployed.styles";

const WAYS = [
  { value: "same", label: COPY.same },
  { value: "months", label: COPY.months },
] as const;

const ROWS = [
  ["profit", COPY.row.profit],
  ["jobPay", COPY.row.jobPay],
  ["incomeTax", COPY.row.incomeTax],
  ["nationalInsurance", COPY.row.nationalInsurance],
  ["takenFromPay", COPY.row.takenFromPay],
  ["tax", COPY.row.tax],
  ["setAside", COPY.row.setAside],
] as const;

type MoneyKey = "profit" | "profitAfter" | "jobFirst" | "taxTaken" | "jobLater";

export interface PlanSelfEmployedProps {
  draft: SelfEmployedDraft;
  offered: ReadonlyArray<PickedLine>;
  thisMonth: string;
  form: PlanFieldForm;
  hasNotice: boolean;
  onDraft: (draft: SelfEmployedDraft) => void;
}

export function PlanSelfEmployed({
  draft,
  offered,
  thisMonth,
  form,
  hasNotice,
  onDraft,
}: PlanSelfEmployedProps) {
  const { testID, errorOf } = form;
  const { month, by, firstMonths } = draft;
  const last = lastPlanMonth(thisMonth);
  const refusal = selfEmployedRefusal(draft);
  if (draft.rates === null || refusal !== null) {
    return (
      <InlineAlert
        tone="info"
        haptic={false}
        message={[...(refusal === null ? [] : [refusal]), PLAN_FORM_PROBLEM.taxRates].join(" ")}
        testID={`${testID}-taxRates`}
      />
    );
  }
  const change = (over: Partial<SelfEmployedDraft>) => onDraft({ ...draft, ...over });
  const money = (field: MoneyKey, label: string, hint: string, optional = false) => (
    <PlanMoneyField
      label={label}
      hint={hint}
      optional={optional}
      field={field}
      value={draft[field]}
      form={form}
      onChange={(value) => change({ [field]: value })}
    />
  );
  const estimate = selfEmployedEstimate(draft, thisMonth, last);
  return (
    <>
      <Text textStyle="body.sm" color="secondary">
        {COPY.keeps}
      </Text>
      <BudgetMonthField
        label={COPY.month}
        error={errorOf("from")}
        value={month}
        today={thisMonth}
        emptyLabel={DATES.chooseMonth}
        onChange={(next) => onDraft(withWorkMonth(draft, next))}
        testID={`${testID}-from`}
      />
      {offered.length > 0 ? (
        <>
          <PlanLineChoices
            label={COPY.lines}
            offered={offered}
            picked={draft.lines}
            onPick={(lines) => change({ lines })}
            testID={`${testID}-line`}
          />
          <Text textStyle="body.sm" color="secondary">
            {COPY.linesHint}
          </Text>
        </>
      ) : null}
      <PlanChoice
        label={COPY.by}
        options={WAYS}
        value={by}
        error={errorOf("profitBy")}
        onChange={(way) => change({ by: way, profit: null, firstMonths: {}, profitAfter: null })}
        testID={`${testID}-profitBy`}
      />
      {by === "same" ? money("profit", COPY.profit, COPY.profitHint) : null}
      {by === "months" && month !== null ? (
        <>
          <Text accessibilityRole="header" textStyle="label.md">
            {COPY.profitMonths}
          </Text>
          <Text textStyle="body.sm" color="secondary">
            {COPY.profitMonthsHint}
          </Text>
          {errorOf("profitMonths") ? (
            <InlineAlert
              haptic={false}
              message={PLAN_FORM_PROBLEM.profitMonths}
              testID={`${testID}-profitMonths`}
            />
          ) : null}
          {profitMonths(month, last).map(({ field, month: when }) => (
            <PlanMoneyField
              key={field}
              optional
              label={budgetMonthLabel(when)}
              field={field}
              value={firstMonths[field] ?? null}
              form={form}
              onChange={(value) => change({ firstMonths: { ...firstMonths, [field]: value } })}
            />
          ))}
          {money("profitAfter", COPY.profitAfter, COPY.profitAfterHint)}
        </>
      ) : null}
      {money("jobFirst", COPY.jobFirst(month), COPY.jobFirstHint)}
      {money("taxTaken", COPY.taxTaken, COPY.taxTakenHint, true)}
      {asksLaterJobPay(draft, last) ? money("jobLater", COPY.jobLater, COPY.jobLaterHint) : null}
      {estimate ? (
        <Tax
          draft={draft}
          estimate={estimate}
          hasNotice={hasNotice}
          testID={`${testID}-self-employed`}
        />
      ) : null}
    </>
  );
}

function Tax({
  draft,
  estimate,
  hasNotice,
  testID,
}: {
  draft: SelfEmployedDraft;
  estimate: SelfEmployedEstimate;
  hasNotice: boolean;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const words = useFigureWords();
  const { paid, notes } = selfEmployedPayments(estimate);
  const basis = selfEmployedNotes(draft);
  const note = (line: string) => (
    <Text
      key={line}
      textStyle="body.sm"
      color="secondary"
      tabular
      accessibilityLabel={words.spoken(line)}
    >
      {words.shown(line)}
    </Text>
  );
  return (
    <View style={styles.result} testID={testID}>
      <View style={styles.badge}>
        <StatusBadge label={PLAN_RESULT.illustration} />
      </View>
      <ProjectionNotice
        lead={ZONE.unverifiedBanner}
        leadOnly={hasNotice}
        testID={`${testID}-notice`}
      />
      <Text accessibilityRole="header" textStyle="heading.sm">
        {COPY.working}
      </Text>
      {estimate.years.map((year) => (
        <Year key={year.taxYear} year={year} testID={`${testID}-${year.taxYear.slice(0, 4)}`} />
      ))}
      {note(COPY.setAsideNote)}
      <View style={styles.figures}>
        <Text textStyle="label.md">{COPY.leaves}</Text>
        {paid.map((line) => (
          <Text key={line} textStyle="label.md" tabular accessibilityLabel={words.spoken(line)}>
            {words.shown(line)}
          </Text>
        ))}
      </View>
      {[...notes, ...selfEmployedRates(basis), COPY.leftOut].map(note)}
      <CollapsibleDrawer
        label={COPY.assumptions}
        openLabel={COPY.assumptions}
        testID={`${testID}-assumptions`}
      >
        {selfEmployedAssumptions(basis).map((line) => (
          <Text key={line} textStyle="body.sm" color="secondary" tabular>
            {line}
          </Text>
        ))}
      </CollapsibleDrawer>
    </View>
  );
}

function Year({ year, testID }: { year: SelfEmployedYear; testID: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const { hidden } = useFigureWords();
  return (
    <View style={styles.figures} testID={testID}>
      <Text textStyle="label.md" tabular>
        {`${COPY.aYear} ${year.taxYear}`}
      </Text>
      <Card padding="none">
        {ROWS.map(([row, label], index) => (
          <View
            key={row}
            accessible
            accessibilityLabel={`${label}, ${hidden ? HIDE_AMOUNTS.spoken : spokenPounds(year[row])}`}
            style={[styles.row, index > 0 ? styles.divided : null, stacked ? styles.stacked : null]}
            testID={`${testID}-${row}`}
          >
            <Text textStyle="body.md" style={stacked ? null : styles.name}>
              {label}
            </Text>
            <Money value={year[row]} />
          </View>
        ))}
      </Card>
    </View>
  );
}
