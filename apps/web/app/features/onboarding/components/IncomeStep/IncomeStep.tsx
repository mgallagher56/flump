import {
  EMPLOYMENT_OPTIONS,
  EMPLOYMENT_OPTIONS_OUTSIDE_UK,
  INCOME,
  INCOME_MODE_OPTIONS,
  REGION_OPTIONS,
  STEP_ACTIONS,
  STUDENT_LOAN_OPTIONS,
} from "@flump/copy/onboarding";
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
import { optionValue } from "~/utils/optionValue";
import { AGE_ERROR, AGE_MAX, AGE_MIN, isInvalidAge } from "../../age";
import { STEP_LABELS } from "../../types";
import type { OnboardingValues } from "../../types";
import { StepFrame } from "../StepFrame/StepFrame";
import { incomeStepRecipe } from "./IncomeStep.styles";

/** Example yearly salaries, offered as shortcuts. Not a recommendation or a comparison. */
const SALARY_PRESETS = [32_000, 45_000, 65_000] as const;

export const MISSING_GROSS_ERROR = INCOME.missingGross;
export const MISSING_TAKE_HOME_ERROR = INCOME.missingTakeHome;
export const MISSING_REGION_ERROR = INCOME.missingRegion;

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
      description={ukRules ? INCOME.description : INCOME.descriptionOutsideUk}
      focusOnMount={focusOnMount}
      summary={summary}
      id="income"
      nextLabel={STEP_ACTIONS.next}
      onNext={onNext}
      title={STEP_LABELS.income}
    >
      <div className={classes.pair}>
        <FormField error={ageError} id="baseline-age" label={INCOME.ageLabel}>
          {(field) => (
            <WholeNumberInput
              {...controlProps(field)}
              max={AGE_MAX}
              min={AGE_MIN}
              onValueChange={(age) => update({ age })}
              placeholder={INCOME.agePlaceholder}
              value={values.age}
            />
          )}
        </FormField>
      </div>

      <RadioCardGroup
        id="onboarding-employment"
        legend={INCOME.employmentLegend}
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
          legend={INCOME.incomeModeLegend}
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
        <FormField error={incomeError} id="baseline-income" label={INCOME.grossLabel} required>
          {(field) => (
            <>
              <CurrencyInput
                {...controlProps(field)}
                min={0}
                onValueChange={(grossSalary) => update({ grossSalary })}
                placeholder={INCOME.grossPlaceholder}
                value={values.grossSalary}
              />
              <fieldset className={classes.presets}>
                <legend className={classes.presetLabel}>{INCOME.examplesLabel}</legend>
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
        <FormField error={incomeError} id="baseline-income" label={INCOME.takeHomeLabel} required>
          {(field) => (
            <CurrencyInput
              {...controlProps(field)}
              min={0}
              onValueChange={(monthlyTakeHome) => update({ monthlyTakeHome })}
              placeholder={INCOME.takeHomePlaceholder}
              value={values.monthlyTakeHome}
            />
          )}
        </FormField>
      )}

      {ukRules ? (
        <>
          <FormField
            error={regionError}
            hint={INCOME.regionHint}
            id="baseline-tax-region"
            label={INCOME.regionLabel}
            required
          >
            {(field) => (
              <Select
                {...controlProps(field)}
                onChange={(event) =>
                  update({ taxRegion: optionValue(REGION_OPTIONS, event.target.value) ?? null })
                }
                options={REGION_OPTIONS}
                placeholder={INCOME.regionPlaceholder}
                value={values.taxRegion ?? ""}
              />
            )}
          </FormField>

          <FormField id="baseline-student-loan" label={INCOME.studentLoanLabel}>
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
