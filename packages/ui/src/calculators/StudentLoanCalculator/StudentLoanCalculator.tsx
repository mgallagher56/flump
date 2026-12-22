import { persistOnboardingSeed } from "@flump/finance-engine";
import type { OnboardingSeedPayload } from "@flump/finance-engine";
import {
  floorAtZero,
  STUDENT_LOAN_TOOL_EXAMPLE,
  STUDENT_LOAN_TOOL_LIMITS,
  studentLoanTool,
} from "@flump/finance-engine/calculators";
import type { StudentLoanToolPlan } from "@flump/finance-engine/calculators";
import { ArrowRight } from "lucide-react";
import type { FC } from "react";
import { useMemo, useState } from "react";
import { ProjectionNotice } from "../../patterns/ProjectionNotice/ProjectionNotice";
import { SimulatorSplitLayout } from "../../patterns/SimulatorSplitLayout/SimulatorSplitLayout";
import { Button } from "../../primitives/Button/Button";
import { CollapsibleDrawer } from "../../primitives/CollapsibleDrawer/CollapsibleDrawer";
import { FormField } from "../../primitives/FormField/FormField";
import { Icon } from "../../primitives/Icon/Icon";
import { KpiCard } from "../../primitives/KpiCard/KpiCard";
import { LiveRegion } from "../../primitives/LiveRegion/LiveRegion";
import { formatMoney, Money } from "../../primitives/Money/Money";
import { Select } from "../../primitives/Select/Select";
import { SliderField } from "../../primitives/SliderField/SliderField";
import { ctaLabel } from "../ctaLabel";
import {
  studentLoanContent,
  studentLoanControls,
  studentLoanCta,
  studentLoanExplainer,
  studentLoanHeader,
  studentLoanIntro,
  studentLoanOutcomes,
  studentLoanOutcomeText,
  studentLoanRoot,
  studentLoanTitle,
} from "./StudentLoanCalculator.styles";

export type StudentLoanPlanOption = StudentLoanToolPlan;

const money = (n: number) => formatMoney(n).text;
const whole = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

/** Every user-facing string, in one place (COPY-AUDIT, PR 10, student loan rows). */
export const STUDENT_LOAN_COPY = {
  title: "UK student loan repayment calculator",
  intro:
    "Any balance left on a UK student loan is written off after 25 to 40 years, depending on the plan. This estimates whether repayments pay off the balance before then.",
  plan: "Student loan plan",
  plans: [
    { value: "plan1", label: "Plan 1 (England or Wales before 2012, Northern Ireland)" },
    // Dates unchanged pending the owner's GOV.UK check (COPY-AUDIT "Needs the owner").
    { value: "plan2", label: "Plan 2 (2012–2023 England/Wales)" },
    { value: "plan4", label: "Plan 4 (Scotland)" },
    { value: "plan5", label: "Plan 5 (England, from 2023)" },
    { value: "postgrad", label: "Postgraduate loan (master's or doctoral)" },
  ] as const satisfies ReadonlyArray<{ value: StudentLoanPlanOption; label: string }>,
  salary: "Yearly salary before tax",
  balance: "Student loan balance",
  kpiMonth: "Estimated repayment a month",
  kpiMonthSubtext: "A share of pay above the plan's threshold, taken from your salary.",
  kpiOutcome: "Estimated outcome",
  outcomeRepaid: "Paid off before write-off",
  outcomeWrittenOff: (years: number) => `Written off after ${years} years`,
  outcomeNothingOwed: "No balance to repay",
  reasonRepaid: "Estimate: repayments at this salary pay off the balance before it is written off.",
  reasonWrittenOff:
    "Estimate: repayments at this salary do not pay off the balance, so the rest is written off then.",
  reasonNothingOwed: "There is no balance left to repay.",
  explainerTitle: "How this is worked out",
  /** "Repayments on this plan are 9% of pay above £29,385 a year." */
  explainerRate: (rate: string, threshold: string) =>
    `Repayments on this plan are ${rate}% of pay above ${threshold} a year.`,
  explainer:
    "This is a rough check, not a year-by-year projection. It assumes interest of 6.5% a year and that your salary stays the same.",
  controlsLabel: "Student loan details",
  contentLabel: "Estimated student loan repayments",
} as const;

export const STUDENT_LOAN_DEFAULT_CTA = "Continue to sign up";

/** Spoken after inputs settle (COPY-AUDIT row for the live region). */
export const studentLoanAnnouncement = (monthly: string, annual: string) =>
  `Illustration: estimated repayment ${monthly} a month, ${annual} a year`;

/** What the button pre-fills for sign-up (shape unchanged from earlier versions). */
export type StudentLoanSeedPayload = Omit<OnboardingSeedPayload, "studentLoanPlan"> & {
  annualIncome: number;
  studentLoanPlan: StudentLoanPlanOption;
};

export interface StudentLoanCalculatorProps {
  onSaveAndContinue?: (payload: StudentLoanSeedPayload) => void;
  ctaText?: string | null;
  /** When false, entered figures are not written to the onboarding seed in local storage. Default true. */
  persistSeed?: boolean;
  /** Starting values (examples, not anyone's saved figures). */
  initialPlan?: StudentLoanPlanOption;
  initialSalary?: number;
  initialBalance?: number;
  /** Inside a tool page that already shows the title and description: hide this calculator's own title and intro. */
  embedded?: boolean;
  /**
   * The tax year whose thresholds apply. Defaults to the current one; tests and stories pass a
   * year (a plan with no published threshold for it shows the engine's line instead of figures).
   */
  taxYear?: string;
}

/**
 * Signed-out tool: the repayment a UK student loan plan takes from a salary, and whether those
 * repayments are projected to pay off the balance before it is written off. Facts only: it makes
 * no suggestion about overpaying or investing. Figures, limits, floors and the outcome come from
 * the engine's `studentLoanTool`; this component formats the results.
 */
export const StudentLoanCalculator: FC<StudentLoanCalculatorProps> = ({
  onSaveAndContinue,
  ctaText = STUDENT_LOAN_DEFAULT_CTA,
  persistSeed = true,
  initialPlan = STUDENT_LOAN_TOOL_EXAMPLE.plan,
  initialSalary = STUDENT_LOAN_TOOL_EXAMPLE.salary,
  initialBalance = STUDENT_LOAN_TOOL_EXAMPLE.balance,
  embedded = false,
  taxYear,
}) => {
  const [plan, setPlan] = useState<StudentLoanPlanOption>(initialPlan);
  // Held at 0 so a negative entry never reaches the engine.
  const [salary, setSalary] = useState(floorAtZero(initialSalary));
  const [balance, setBalance] = useState(floorAtZero(initialBalance));

  // A plan with no published threshold for the year (Plan 1 and Plan 4 in 2027/28) is refused,
  // and a year that collects nothing on the plan (Plan 5 before 2026/27) has no estimate either:
  // the engine's one line stands in place of the estimate, so no threshold is ever shown beside a
  // repayment of £0.
  const { state } = useMemo(
    () => studentLoanTool({ plan, salary, balance, taxYear }),
    [plan, salary, balance, taxYear],
  );
  const evaluation = state.kind === "estimate" ? state : null;
  const refusalNotice = state.kind === "notice" ? state.notice : null;

  const outcomeValue =
    evaluation?.outcome === "nothingOwed"
      ? STUDENT_LOAN_COPY.outcomeNothingOwed
      : evaluation?.outcome === "repaid"
        ? STUDENT_LOAN_COPY.outcomeRepaid
        : STUDENT_LOAN_COPY.outcomeWrittenOff(evaluation?.writeOffYears ?? 0);
  const outcomeReason =
    evaluation?.outcome === "nothingOwed"
      ? STUDENT_LOAN_COPY.reasonNothingOwed
      : evaluation?.outcome === "repaid"
        ? STUDENT_LOAN_COPY.reasonRepaid
        : STUDENT_LOAN_COPY.reasonWrittenOff;

  const announcement = evaluation
    ? studentLoanAnnouncement(money(evaluation.monthlyRepayment), money(evaluation.annualRepayment))
    : (refusalNotice ?? "");

  const handleSave = () => {
    const payload: StudentLoanSeedPayload = {
      annualIncome: salary,
      studentLoanPlan: plan,
      inferredModules: ["accounts", "budget", "tax"],
      timestamp: Date.now(),
    };
    // The seed reader normalises the plan spelling (normalizeStudentLoanPlan).
    if (persistSeed) {
      persistOnboardingSeed(payload);
    }
    if (onSaveAndContinue) {
      onSaveAndContinue(payload);
    } else if (typeof window !== "undefined") {
      window.location.href = "/signup";
    }
  };

  const controls = (
    <div className={studentLoanControls()}>
      <FormField label={STUDENT_LOAN_COPY.plan}>
        {(field) => (
          <Select
            aria-describedby={field.describedBy}
            id={field.id}
            options={STUDENT_LOAN_COPY.plans}
            value={plan}
            onChange={(e) => setPlan(e.target.value as StudentLoanPlanOption)}
          />
        )}
      </FormField>
      <SliderField
        format="currency"
        label={STUDENT_LOAN_COPY.salary}
        max={STUDENT_LOAN_TOOL_LIMITS.salary.max}
        min={STUDENT_LOAN_TOOL_LIMITS.salary.min}
        step={STUDENT_LOAN_TOOL_LIMITS.salary.step}
        value={salary}
        onChange={(v) => setSalary(floorAtZero(v))}
      />
      <SliderField
        format="currency"
        label={STUDENT_LOAN_COPY.balance}
        max={STUDENT_LOAN_TOOL_LIMITS.balance.max}
        min={STUDENT_LOAN_TOOL_LIMITS.balance.min}
        step={STUDENT_LOAN_TOOL_LIMITS.balance.step}
        value={balance}
        onChange={(v) => setBalance(floorAtZero(v))}
      />
    </div>
  );

  const content = !evaluation ? (
    <div className={studentLoanContent()}>
      <p className={studentLoanExplainer()} data-testid="student-loan-refusal">
        {refusalNotice}
      </p>
      {ctaText === null ? null : (
        <Button className={studentLoanCta()} size="md" variant="primary" onClick={handleSave}>
          {ctaLabel(ctaText)} <Icon icon={ArrowRight} size="sm" />
        </Button>
      )}
    </div>
  ) : (
    <div className={studentLoanContent()}>
      {/* The question is "paid off or written off first", so the worded answer leads, set in a
          text style (KpiCard's value style is for figures). The monthly repayment supports it. */}
      <div
        className={studentLoanOutcomes()}
        data-density="compact"
        data-testid="student-loan-outcomes"
      >
        <KpiCard
          label={STUDENT_LOAN_COPY.kpiOutcome}
          subtext={outcomeReason}
          value={<span className={studentLoanOutcomeText()}>{outcomeValue}</span>}
        />
        <KpiCard
          label={STUDENT_LOAN_COPY.kpiMonth}
          subtext={STUDENT_LOAN_COPY.kpiMonthSubtext}
          value={<Money size="lg" value={evaluation.monthlyRepayment} />}
        />
      </div>

      {ctaText === null ? null : (
        <Button className={studentLoanCta()} size="md" variant="primary" onClick={handleSave}>
          {ctaLabel(ctaText)} <Icon icon={ArrowRight} size="sm" />
        </Button>
      )}

      {/* Closed by default: the working adds figures, so it stays out of the first view. */}
      <CollapsibleDrawer title={STUDENT_LOAN_COPY.explainerTitle} variant="quiet">
        <div className={studentLoanExplainer()}>
          <p>
            {STUDENT_LOAN_COPY.explainerRate(
              whole.format(evaluation.ratePercent),
              money(evaluation.threshold),
            )}{" "}
            {STUDENT_LOAN_COPY.explainer}
          </p>
        </div>
      </CollapsibleDrawer>

      <ProjectionNotice />
    </div>
  );

  return (
    <div className={studentLoanRoot()} data-testid="student-loan-tool">
      {embedded ? null : (
        <div className={studentLoanHeader()}>
          <h2 className={studentLoanTitle()}>{STUDENT_LOAN_COPY.title}</h2>
          <p className={studentLoanIntro()}>{STUDENT_LOAN_COPY.intro}</p>
        </div>
      )}

      <SimulatorSplitLayout
        content={content}
        contentLabel={STUDENT_LOAN_COPY.contentLabel}
        controls={controls}
        controlsLabel={STUDENT_LOAN_COPY.controlsLabel}
      />
      <LiveRegion debounceMs={1000} message={announcement} visuallyHidden />
    </div>
  );
};

export default StudentLoanCalculator;
