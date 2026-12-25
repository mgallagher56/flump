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
  useOrbArea,
  VisuallyHidden,
} from "@repo/ui";
import { EmptyStateFrame } from "@repo/ui/patterns/EmptyState/EmptyState.frame";
import { lazy, Suspense, useMemo, useState } from "react";
import type { FC, ReactNode } from "react";
import { Link } from "react-router";
import type { GoalOrderSaves } from "../../useGoalOrder";
import type { YearStart } from "../../useYearStart";
import { GoalsInOrderSection } from "../GoalsInOrderSection/GoalsInOrderSection";
import { MoneyInOutSection } from "../MoneyInOutSection/MoneyInOutSection";
import { YearPlanControls } from "../YearPlanControls/YearPlanControls";
import { YearPlanMonths } from "../YearPlanMonths/YearPlanMonths";
import { emptyPicture, endingLayout, noIncome } from "./YearPlanPage.styles";

const BUDGET_PATH = "/app/budget";

/**
 * The empty page's picture, loaded only when there is no budget to plan from: the drawings are
 * heavy, and most visits never show one. It is decoration, so where its file cannot be fetched its
 * space stays empty.
 */
const EmptyPicture = lazy<FC>(() =>
  import("../YearPlanEmptyPicture/YearPlanEmptyPicture").then(
    (module) => ({ default: module.YearPlanEmptyPicture }),
    () => ({ default: () => null }),
  ),
);

export interface YearPlanPageProps {
  facts: YearPlanFacts;
  yearStart: YearStart;
  ukRules: boolean;
  showsMoneyInOut: boolean;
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
  // As `EmptyState` does: pictures and orbs belong to the app's areas, so a story shows neither.
  const hasPicture = useOrbArea() !== undefined;
  const header = <PageHeader description={YEAR_PLAN.description} title={YEAR_PLAN.title} />;

  if (facts.lines.length === 0) {
    return (
      <PageBody id="year-plan">
        {header}
        <EmptyStateFrame
          action={
            <Button asChild>
              <Link to={BUDGET_PATH}>{YEAR_PLAN.toBudget}</Link>
            </Button>
          }
          artwork={
            hasPicture ? (
              <div className={emptyPicture()}>
                <Suspense fallback={null}>
                  <EmptyPicture />
                </Suspense>
              </div>
            ) : null
          }
          description={YEAR_PLAN.empty}
          id="year-plan-empty"
          showOrbs={hasPicture}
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
