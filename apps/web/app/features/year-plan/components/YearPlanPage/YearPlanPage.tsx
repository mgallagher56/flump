import {
  leftOverOverText,
  notSetText,
  setAsideText,
  shortMonthsNeed,
  shortOverText,
  YEAR_PLAN,
  yearPlanDigits,
  yearPlanMoney,
  yearPlanRange,
} from "@flump/copy/yearPlan";
import { isFigureKnown, selectYearPlan, yearPlanFromMonth } from "@flump/finance-engine";
import type { GoalOrderFacts, YearPlan, YearPlanBills, YearPlanFacts } from "@flump/finance-engine";
import { CalendarDays } from "@flump/icons/web";
import {
  Button,
  Card,
  HeroFigure,
  InlineAlert,
  PageBody,
  PageHeader,
  PageSection,
  ProjectionNotice,
  VisuallyHidden,
} from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import { LateEmptyState } from "~/components/structure/LateEmptyState/LateEmptyState";
import type { GoalOrderSaves } from "../../useGoalOrder";
import type { YearStart } from "../../useYearStart";
import { GoalsInOrderSection } from "../GoalsInOrderSection/GoalsInOrderSection";
import { MoneyInOutSection } from "../MoneyInOutSection/MoneyInOutSection";
import { YearPlanControls } from "../YearPlanControls/YearPlanControls";
import { YearPlanMonths } from "../YearPlanMonths/YearPlanMonths";
import { endingLayout, noIncome } from "./YearPlanPage.styles";

const BUDGET_PATH = "/app/budget";

export interface YearPlanPageProps {
  facts: YearPlanFacts;
  yearStart: YearStart;
  ukRules: boolean;
  showsMoneyInOut: boolean;
  showsNextYear?: boolean;
  goals?: { facts: GoalOrderFacts | null; order: GoalOrderSaves; onRetry: () => void };
  children?: ReactNode;
}

const Ending: FC<{ plan: YearPlan; hasSavings: boolean }> = ({ plan, hasSavings }) => {
  const { ending } = plan;
  const slots = endingLayout();
  const digits = yearPlanDigits(plan);
  if (!ending || !isFigureKnown(ending)) {
    return (
      <HeroFigure
        emptyPrompt={ending ? notSetText(plan.notSet) : YEAR_PLAN.lastMonth}
        id="year-plan-ending"
        label={YEAR_PLAN.endingTitle}
        notSetLabel={YEAR_PLAN.notSet}
      />
    );
  }
  const { setAside, leftOver, needed } = ending.value;
  const need = shortMonthsNeed(needed, hasSavings, digits);
  return (
    <div className={slots.root}>
      <HeroFigure
        estimateLabel={YEAR_PLAN.estimate}
        id="year-plan-ending"
        label={YEAR_PLAN.endingTitle}
        subline={setAsideText(ending.value)}
        value={setAside}
        valueFormat={{ fractionDigits: digits }}
      />
      {leftOver === null ? null : (
        <Card className={slots.beside} grain="figure" padding="lg">
          <p className={slots.label}>
            {leftOver < 0 ? shortOverText(ending.value) : leftOverOverText(ending.value)}
          </p>
          <p className={slots.figure} id="year-plan-left-over">
            {yearPlanMoney(Math.abs(leftOver), digits)}
          </p>
          <p className={slots.text}>{YEAR_PLAN.leftOverApart}</p>
          {need ? <p className={slots.text}>{need}</p> : null}
        </Card>
      )}
    </div>
  );
};

export const YearPlanPage: FC<YearPlanPageProps> = ({
  facts,
  yearStart,
  ukRules,
  showsMoneyInOut,
  showsNextYear,
  goals,
  children,
}) => {
  const [yearsAhead, setYearsAhead] = useState<0 | 1>(0);
  const [moved, setMoved] = useState(false);
  const [bills, setBills] = useState<YearPlanBills>("landing");
  const plan = useMemo(
    () =>
      selectYearPlan({
        ...facts,
        bills,
        fromMonth: yearPlanFromMonth(yearStart.month, facts.thisMonth, yearsAhead),
      }),
    [facts, bills, yearStart.month, yearsAhead],
  );
  const header = <PageHeader description={YEAR_PLAN.description} title={YEAR_PLAN.title} />;

  if (facts.lines.length === 0) {
    return (
      <PageBody id="year-plan">
        {header}
        <LateEmptyState
          action={
            <Button asChild>
              <Link to={BUDGET_PATH}>{YEAR_PLAN.toBudget}</Link>
            </Button>
          }
          description={YEAR_PLAN.empty}
          id="year-plan-empty"
          scene="feature-budget"
          title={YEAR_PLAN.emptyTitle}
        />
      </PageBody>
    );
  }

  const hasLinkedLine = facts.lines.some((line) => line.linked);
  return (
    <PageBody id="year-plan">
      {header}
      <Ending hasSavings={facts.savings !== null} plan={plan} />
      {yearStart.error ? <InlineAlert tone="danger">{yearStart.error}</InlineAlert> : null}
      <YearPlanControls
        bills={bills}
        onBillsChange={setBills}
        onStartChange={(month) => {
          setMoved(true);
          yearStart.onChange(month);
        }}
        onYearsAheadChange={(next) => {
          setMoved(true);
          setYearsAhead(next);
        }}
        showsNextYear={showsNextYear}
        startMonth={yearStart.month}
        ukRules={ukRules}
        yearsAhead={yearsAhead}
      />
      <VisuallyHidden aria-live="polite">{moved ? yearPlanRange(plan) : null}</VisuallyHidden>
      <PageSection
        description={yearPlanRange(plan)}
        domain="budget"
        icon={CalendarDays}
        id="year-plan-months"
        title={YEAR_PLAN.monthsTitle}
      >
        {plan.hasIncome ? null : <p className={noIncome()}>{YEAR_PLAN.noIncome}</p>}
        <YearPlanMonths key={plan.months[0]?.month} plan={plan} />
        <ProjectionNotice
          lead={
            hasLinkedLine ? `${YEAR_PLAN.endingBills} ${YEAR_PLAN.linked}` : YEAR_PLAN.endingBills
          }
        />
      </PageSection>
      {showsMoneyInOut ? <MoneyInOutSection plan={plan} /> : null}
      {goals ? <GoalsInOrderSection {...goals} /> : null}
      {children}
    </PageBody>
  );
};
