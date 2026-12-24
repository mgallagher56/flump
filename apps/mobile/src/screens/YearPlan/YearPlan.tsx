import {
  leftOverOverText,
  notSetText,
  setAsideText,
  shortMonthsNeed,
  shortOverText,
  YEAR_PLAN,
  yearPlanDigits,
  yearPlanRange,
  yearStartOptions,
} from "@flump/copy/yearPlan";
import {
  isFigureKnown,
  selectYearPlan,
  yearPlanFactsFromRows,
  yearPlanFromMonth,
} from "@flump/finance-engine/budget";
import type { YearPlan as Plan, YearPlanBills } from "@flump/finance-engine/budget";
import type { PlanTry } from "@flump/finance-engine/plans";
import { useMemo, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { ErrorState } from "../../components/ErrorState/ErrorState";
import { FormField } from "../../components/FormField/FormField";
import { HeroFigure } from "../../components/HeroFigure/HeroFigure";
import { InlineAlert } from "../../components/InlineAlert/InlineAlert";
import { formatPounds, Money } from "../../components/Money/Money";
import { MoneyInOut } from "../../components/MoneyInOut/MoneyInOut";
import { OptionList } from "../../components/OptionList/OptionList";
import { ProjectionNotice } from "../../components/ProjectionNotice/ProjectionNotice";
import { Screen } from "../../components/Screen/Screen";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SelectField } from "../../components/SelectField/SelectField";
import { Text } from "../../components/Text/Text";
import { ThingsToTry } from "../../components/ThingsToTry/ThingsToTry";
import { YearPlanMonths } from "../../components/YearPlanMonths/YearPlanMonths";
import { CHECK_IN } from "../../copy/checkIn";
import { useUkRules } from "../../country/ukRules";
import { useBudgetEntriesQuery } from "../../data/budget";
import { useCheckInQueries } from "../../data/checkIn";
import { useFeatures } from "../../data/features";
import { useProfile } from "../../data/profile";
import { useDelayedLoading } from "../../data/useDelayedLoading";
import { useBudgetData } from "../../features/budget/useBudgetData";
import type { BudgetDataState } from "../../features/budget/useBudgetData";
import { useProfileSaves } from "../../features/settings/useProfileSaves";
import { HideAmountsContext, useAmountsHidden, useHideAmountsHere } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { NotSetUp } from "../NotSetUp/NotSetUp";
import { TermsRequired } from "../TermsRequired/TermsRequired";
import { createStyles } from "./YearPlan.styles";

const EDGES = ["right", "bottom", "left"] as const;

const NEXT_TWELVE = "next";

const BILLS = [
  { value: "landing", label: YEAR_PLAN.landing },
  { value: "spread", label: YEAR_PLAN.spread },
] as const;

export interface YearPlanProps {
  onSignOut: () => void;
  marketingOrigin: string;
  onOpenBudget: () => void;
  onOpenTry: (option: PlanTry) => void;
  offline?: boolean;
  now?: () => Date;
}

export function YearPlan({
  onSignOut,
  marketingOrigin,
  onOpenBudget,
  onOpenTry,
  offline = false,
  now = () => new Date(),
}: YearPlanProps) {
  const data = useBudgetData(now);
  const { refreshAll } = useCheckInQueries();
  const budget = useBudgetEntriesQuery();
  const hideAmounts = useHideAmountsHere();
  if (data.status === "error" && data.problem === "termsNotAccepted") {
    return (
      <TermsRequired
        marketingOrigin={marketingOrigin}
        onRetry={data.retry}
        onSignOut={onSignOut}
        edges={EDGES}
      />
    );
  }
  if (data.status === "notSetUp") {
    return <NotSetUp edges={EDGES} />;
  }
  return (
    <HideAmountsContext.Provider value={hideAmounts}>
      <Screen
        edges={EDGES}
        column="wide"
        testID="year-plan"
        onRefresh={() => Promise.all([refreshAll(), budget.refetch()]).then(() => undefined)}
      >
        <Text color="secondary">{YEAR_PLAN.description}</Text>
        <Body data={data} offline={offline} onOpenBudget={onOpenBudget} onOpenTry={onOpenTry} />
      </Screen>
    </HideAmountsContext.Provider>
  );
}

function Body({
  data,
  offline,
  onOpenBudget,
  onOpenTry,
}: {
  data: Exclude<BudgetDataState, { status: "notSetUp" }>;
  offline: boolean;
  onOpenBudget: () => void;
  onOpenTry: (option: PlanTry) => void;
}) {
  const skeleton = useDelayedLoading(data.status === "loading");
  if (data.status === "error") {
    return (
      <ErrorState
        heading={CHECK_IN.loadErrorHeading}
        body={
          data.problem === "outOfStep" ? CHECK_IN.loadErrorOutOfStepBody : CHECK_IN.loadErrorBody
        }
        retryLabel={CHECK_IN.tryAgain}
        testID="year-plan-error"
        retryTestID="year-plan-retry"
        onRetry={data.retry}
      />
    );
  }
  if (data.status === "loading") {
    return skeleton ? (
      <HeroFigure
        label={YEAR_PLAN.endingTitle}
        value={null}
        loading
        loadingLabel={YEAR_PLAN.loading}
        testID="year-plan-loading"
      />
    ) : null;
  }
  if (data.page.isEmpty) {
    return (
      <EmptyState
        title={YEAR_PLAN.emptyTitle}
        description={YEAR_PLAN.empty}
        actions={[
          {
            label: YEAR_PLAN.toBudget,
            variant: "primary",
            onPress: onOpenBudget,
            testID: "year-plan-to-budget",
          },
        ]}
        testID="year-plan-empty"
      />
    );
  }
  return <Ready rows={data.rows} offline={offline} onOpenTry={onOpenTry} />;
}

type Rows = Extract<BudgetDataState, { status: "ready" }>["rows"];

function Ready({
  rows,
  offline,
  onOpenTry,
}: {
  rows: Rows;
  offline: boolean;
  onOpenTry: (option: PlanTry) => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const ukRules = useUkRules();
  const saves = useProfileSaves();
  const saved = useProfile().data?.yearStartMonth ?? null;
  const pending = saves.pending.yearStartMonth;
  const start = pending === undefined ? saved : pending;
  const [yearsAhead, setYearsAhead] = useState<0 | 1>(0);
  const [bills, setBills] = useState<YearPlanBills>("landing");
  const features = useFeatures({ enabled: !offline });
  const showsMoneyInOut = features?.includes("moneyInOut") === true;
  const facts = useMemo(() => yearPlanFactsFromRows(rows), [rows]);
  const planOf = (years: 0 | 1) =>
    selectYearPlan({
      ...facts,
      bills,
      fromMonth: yearPlanFromMonth(start, facts.thisMonth, years),
    });
  const plan = planOf(yearsAhead);
  const moveYear = () => {
    const next = yearsAhead === 0 ? 1 : 0;
    setYearsAhead(next);
    AccessibilityInfo.announceForAccessibility(yearPlanRange(planOf(next)));
  };
  const linked = facts.lines.some((line) => line.linked);
  return (
    <>
      <Ending plan={plan} hasSavings={facts.savings !== null} />
      <View style={styles.controls}>
        {saves.errors.yearStart ? (
          <InlineAlert message={saves.errors.yearStart} testID="year-plan-start-error" />
        ) : null}
        <FormField label={YEAR_PLAN.startLabel} testID="year-plan-start-field">
          <SelectField
            label={YEAR_PLAN.startLabel}
            options={yearStartOptions(ukRules).map(({ month, label }) => ({
              value: month === null ? NEXT_TWELVE : String(month),
              label,
            }))}
            value={start === null ? NEXT_TWELVE : String(start)}
            editable={!offline}
            busy={saves.busy.has("yearStart")}
            testID="year-plan-start"
            onChange={(value) =>
              void saves.save(
                "yearStart",
                { yearStartMonth: value === NEXT_TWELVE ? null : Number(value) },
                YEAR_PLAN.saveFailed,
              )
            }
          />
        </FormField>
        <OptionList
          label={YEAR_PLAN.billsLabel}
          hint={bills === "landing" ? YEAR_PLAN.landingWhy : YEAR_PLAN.spreadWhy}
          variant="segmented"
          options={BILLS}
          value={bills}
          onChange={setBills}
          testID="year-plan-bills"
        />
        <Button
          label={yearsAhead === 0 ? YEAR_PLAN.yearAfter : YEAR_PLAN.yearBefore}
          variant="outline"
          style={styles.yearsAhead}
          onPress={moveYear}
          testID="year-plan-years-ahead"
        />
      </View>
      <SectionHeader
        title={YEAR_PLAN.monthsTitle}
        description={yearPlanRange(plan)}
        tile={{ name: "calendar-days", tone: "rose" }}
        testID="year-plan-months-header"
      />
      {plan.hasIncome ? null : <Text color="secondary">{YEAR_PLAN.noIncome}</Text>}
      <YearPlanMonths key={plan.months[0]?.month} plan={plan} />
      <ProjectionNotice
        lead={linked ? `${YEAR_PLAN.endingBills} ${YEAR_PLAN.linked}` : YEAR_PLAN.endingBills}
      />
      {showsMoneyInOut ? <MoneyInOut plan={plan} /> : null}
      {features?.includes("plans") ? (
        <ThingsToTry plusOn={features.includes("plus")} onOpen={onOpenTry} />
      ) : null}
    </>
  );
}

function Ending({ plan, hasSavings }: { plan: Plan; hasSavings: boolean }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const hidden = useAmountsHidden();
  const { ending } = plan;
  const digits = yearPlanDigits(plan);
  if (!ending || !isFigureKnown(ending)) {
    return (
      <HeroFigure
        label={YEAR_PLAN.endingTitle}
        value={null}
        emptyPrompt={ending ? notSetText(plan.notSet) : YEAR_PLAN.lastMonth}
        testID="year-plan-ending"
      />
    );
  }
  const { setAside, leftOver, needed } = ending.value;
  const need = hidden ? "" : shortMonthsNeed(needed, hasSavings, digits);
  const short = !hidden && leftOver !== null && leftOver < 0;
  return (
    <>
      <HeroFigure
        label={YEAR_PLAN.endingTitle}
        estimateLabel={YEAR_PLAN.estimate}
        value={setAside}
        text={digits === 2 ? formatPounds(setAside, 2) : undefined}
        caption={setAsideText(ending.value)}
        testID="year-plan-ending"
      />
      {leftOver === null ? null : (
        <Card>
          <View style={styles.leftOver} testID="year-plan-left-over">
            <Text textStyle="label.md" color="secondary">
              {short ? shortOverText(ending.value) : leftOverOverText(ending.value)}
            </Text>
            <Money value={Math.abs(leftOver)} size="lg" fractionDigits={digits} />
            <Text textStyle="body.sm" color="secondary">
              {YEAR_PLAN.leftOverApart}
            </Text>
            {need ? (
              <Text textStyle="body.sm" color="secondary" tabular>
                {need}
              </Text>
            ) : null}
          </View>
        </Card>
      )}
    </>
  );
}
