import {
  Button,
  CurrencyInput,
  controlProps,
  FormField,
  RadioCardGroup,
  Select,
  WholeNumberInput,
} from "@repo/ui";
import type { FC, ReactNode } from "react";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import type { TaxRegion } from "~/hooks/useUserProfile";
import { optionValue } from "~/utils/optionValue";
import { AGE_ERROR, AGE_MAX, AGE_MIN, isInvalidAge } from "../../age";
import { STEP_LABELS } from "../../types";
import type { EmploymentType, IncomeMode, OnboardingValues } from "../../types";
import { StepFrame } from "../StepFrame/StepFrame";
import { incomeStepRecipe } from "./IncomeStep.styles";

/** Example yearly salaries, offered as shortcuts. Not a recommendation or a comparison. */
const SALARY_PRESETS = [32_000, 45_000, 65_000] as const;

export const MISSING_GROSS_ERROR = "Enter your yearly salary before tax";
export const MISSING_TAKE_HOME_ERROR = "Enter your monthly take-home pay";
export const MISSING_REGION_ERROR = "Choose where you pay tax";

const REGION_OPTIONS = [
  { value: "ENGLAND", label: "England" },
  { value: "WALES", label: "Wales" },
  { value: "SCOTLAND", label: "Scotland" },
  { value: "NORTHERN_IRELAND", label: "Northern Ireland" },
] as const satisfies ReadonlyArray<{ readonly value: TaxRegion; readonly label: string }>;

const STUDENT_LOAN_OPTIONS = [
  { value: "NONE", label: "None" },
  { value: "PLAN_1", label: "Plan 1" },
  { value: "PLAN_2", label: "Plan 2" },
  { value: "PLAN_4", label: "Plan 4 (Scotland)" },
  { value: "PLAN_5", label: "Plan 5" },
  { value: "POSTGRAD", label: "Postgraduate loan" },
];

const EMPLOYMENT_OPTIONS = [
  { value: "employed", label: "Employed", description: "Paid through PAYE" },
  {
    value: "self-employed",
    label: "Self-employed",
    description: "You pay tax through Self Assessment",
  },
] as const satisfies ReadonlyArray<{
  readonly value: EmploymentType;
  readonly label: string;
  readonly description: string;
}>;

/** The same answers without how the UK collects the tax. */
const EMPLOYMENT_OPTIONS_OUTSIDE_UK = [
  { value: "employed", label: "Employed", description: "Paid by an employer" },
  { value: "self-employed", label: "Self-employed", description: "You work for yourself" },
] as const satisfies ReadonlyArray<{
  readonly value: EmploymentType;
  readonly label: string;
  readonly description: string;
}>;

const INCOME_MODE_OPTIONS = [
  { value: "gross", label: "Salary before tax", description: "A year" },
  { value: "net", label: "Take-home pay", description: "A month" },
] as const satisfies ReadonlyArray<{
  readonly value: IncomeMode;
  readonly label: string;
  readonly description: string;
}>;

export interface IncomeStepProps {
  values: OnboardingValues;
  update: (patch: Partial<OnboardingValues>) => void;
  onNext: () => void;
  focusOnMount?: boolean;
  /** The live take-home figure, passed through to the step frame. */
  summary?: ReactNode;
  /** Mark the empty fields Finish needs (set when the review sends the user here). */
  showMissing?: boolean;
  /** False outside the UK: take-home pay is typed, and no tax region or student loan is asked. */
  ukRules?: boolean;
}

export const IncomeStep: FC<IncomeStepProps> = ({
  values,
  update,
  onNext,
  focusOnMount,
  summary,
  showMissing = false,
  ukRules = true,
}) => {
  const classes = incomeStepRecipe();
  const { formatCurrency } = useFormatCurrency();
  const gross = values.incomeMode === "gross";
  // Same rule as deriveOnboardingSummary: income counts once it is above zero.
  const income = gross ? values.grossSalary : values.monthlyTakeHome;
  const incomeMissing = (income ?? 0) <= 0;
  const missingIncomeError = gross ? MISSING_GROSS_ERROR : MISSING_TAKE_HOME_ERROR;
  const incomeError = showMissing && incomeMissing ? missingIncomeError : undefined;
  const regionError = showMissing && values.taxRegion === null ? MISSING_REGION_ERROR : undefined;
  const ageError = isInvalidAge(values.age) ? AGE_ERROR : undefined;

  return (
    <StepFrame
      description={
        ukRules
          ? "We work out your take-home pay from your income. Leave out anything you would rather add later."
          : "Your budget starts from your take-home pay. Leave out anything you would rather add later."
      }
      focusOnMount={focusOnMount}
      summary={summary}
      id="income"
      nextLabel="Next"
      onNext={onNext}
      title={STEP_LABELS.income}
    >
      <div className={classes.pair}>
        <FormField error={ageError} id="baseline-age" label="Your age">
          {(field) => (
            <WholeNumberInput
              {...controlProps(field)}
              max={AGE_MAX}
              min={AGE_MIN}
              onValueChange={(age) => update({ age })}
              placeholder="For example, 32"
              value={values.age}
            />
          )}
        </FormField>
      </div>

      <RadioCardGroup
        id="onboarding-employment"
        legend="How you earn"
        name="onboarding-employment"
        onValueChange={(next) => {
          const employmentType = optionValue(EMPLOYMENT_OPTIONS, next);
          if (employmentType) {
            update({ employmentType });
          }
        }}
        options={ukRules ? EMPLOYMENT_OPTIONS : EMPLOYMENT_OPTIONS_OUTSIDE_UK}
        value={values.employmentType}
      />

      {ukRules ? (
        <RadioCardGroup
          id="onboarding-income-mode"
          legend="How to enter your income"
          name="onboarding-income-mode"
          onValueChange={(next) => {
            const incomeMode = optionValue(INCOME_MODE_OPTIONS, next);
            if (incomeMode) {
              update({ incomeMode });
            }
          }}
          options={INCOME_MODE_OPTIONS}
          value={values.incomeMode}
        />
      ) : null}

      {gross ? (
        <FormField
          error={incomeError}
          id="baseline-income"
          label="Yearly salary before tax"
          required
        >
          {(field) => (
            <>
              <CurrencyInput
                {...controlProps(field)}
                min={0}
                onValueChange={(grossSalary) => update({ grossSalary })}
                placeholder="For example, 45,000"
                value={values.grossSalary}
              />
              <fieldset className={classes.presets}>
                <legend className={classes.presetLabel}>Example salaries</legend>
                {SALARY_PRESETS.map((preset) => (
                  <Button
                    aria-pressed={values.grossSalary === preset}
                    className={classes.presetButton}
                    key={preset}
                    onClick={() => update({ grossSalary: preset })}
                    size="sm"
                    type="button"
                    variant={values.grossSalary === preset ? "secondary" : "outline"}
                  >
                    {formatCurrency(preset)}
                  </Button>
                ))}
              </fieldset>
            </>
          )}
        </FormField>
      ) : (
        <FormField error={incomeError} id="baseline-income" label="Monthly take-home pay" required>
          {(field) => (
            <CurrencyInput
              {...controlProps(field)}
              min={0}
              onValueChange={(monthlyTakeHome) => update({ monthlyTakeHome })}
              placeholder="For example, 2,900"
              value={values.monthlyTakeHome}
            />
          )}
        </FormField>
      )}

      {ukRules ? (
        <>
          <FormField
            error={regionError}
            hint="Scotland has its own income tax rates, so this changes your take-home pay."
            id="baseline-tax-region"
            label="Where do you pay tax?"
            required
          >
            {(field) => (
              <Select
                {...controlProps(field)}
                onChange={(event) =>
                  update({ taxRegion: optionValue(REGION_OPTIONS, event.target.value) ?? null })
                }
                options={REGION_OPTIONS}
                placeholder="Choose where you pay tax"
                value={values.taxRegion ?? ""}
              />
            )}
          </FormField>

          <FormField id="baseline-student-loan" label="Student loan plan">
            {(field) => (
              <Select
                {...controlProps(field)}
                onChange={(event) => update({ studentLoanPlan: event.target.value })}
                options={STUDENT_LOAN_OPTIONS}
                value={values.studentLoanPlan}
              />
            )}
          </FormField>
        </>
      ) : null}
    </StepFrame>
  );
};
