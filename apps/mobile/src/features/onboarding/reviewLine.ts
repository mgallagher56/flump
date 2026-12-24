/**
 * The last step's one line for each step before it: every answer given, in a few words each, such
 * as "£32,000 a year, employed, England". Null when nothing was answered.
 */
import {
  EMPLOYMENT_OPTIONS,
  HOUSING_OPTIONS,
  REGION_OPTIONS,
  REVIEW_LINES,
  STUDENT_LOAN_OPTIONS,
} from "@flump/copy/onboarding";
import { birthYearFromAge, ownsHome, stepHasEntries } from "@flump/finance-engine/onboarding";
import type { OnboardingValues, StepId } from "@flump/finance-engine/onboarding";
import { formatWholePounds } from "../../components/Money/Money";

const percent = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 1 });

const labelOf = (options: ReadonlyArray<{ value: string; label: string }>, value: string) =>
  options.find((option) => option.value === value)?.label ?? null;

const money = (value: number | null, words: (amount: string) => string) =>
  value === null ? null : words(formatWholePounds(value));

function answers(step: StepId, values: OnboardingValues): Array<string | null> {
  switch (step) {
    case "income":
      return [
        values.incomeMode === "gross"
          ? money(values.grossSalary, REVIEW_LINES.salary)
          : money(values.monthlyTakeHome, REVIEW_LINES.takeHome),
        labelOf(EMPLOYMENT_OPTIONS, values.employmentType)?.toLowerCase() ?? null,
        values.taxRegion ? labelOf(REGION_OPTIONS, values.taxRegion) : null,
        values.age !== null && birthYearFromAge(values.age) !== undefined
          ? REVIEW_LINES.age(values.age)
          : null,
        values.studentLoanPlan === "NONE"
          ? null
          : REVIEW_LINES.studentLoan(labelOf(STUDENT_LOAN_OPTIONS, values.studentLoanPlan) ?? ""),
      ];
    case "housing": {
      const status = values.housingStatus;
      return [
        status ? labelOf(HOUSING_OPTIONS, status) : null,
        status === "own_outright" ? null : money(values.monthlyHousingCost, REVIEW_LINES.payment),
        ownsHome(status) ? money(values.propertyValue, REVIEW_LINES.homeWorth) : null,
        status === "mortgage" ? money(values.mortgageBalance, REVIEW_LINES.mortgageLeft) : null,
        money(values.monthlyOtherOutgoings, REVIEW_LINES.other),
      ];
    }
    case "savings":
      return [
        money(values.cashSavings, REVIEW_LINES.saved),
        money(values.pensionPot, REVIEW_LINES.pot),
        values.pensionPercent === null
          ? null
          : REVIEW_LINES.contribution(percent.format(values.pensionPercent / 100)),
        money(values.unsecuredDebt, REVIEW_LINES.owed),
      ];
    case "review":
      return [];
  }
}

export function reviewLine(step: StepId, values: OnboardingValues): string | null {
  // How someone earns always holds a value, so alone it is not an answer.
  if (step === "income" && !stepHasEntries(step, values)) {
    return null;
  }
  const line = answers(step, values)
    .filter((answer) => answer !== null)
    .join(", ");
  return line === "" ? null : line.charAt(0).toUpperCase() + line.slice(1);
}
