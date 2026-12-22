import { CurrencyInput, controlProps, FormField, formFieldRowRecipe, PercentInput } from "@repo/ui";
import type { FC, ReactNode } from "react";
import type { OnboardingValues } from "../../types";
import { StepFrame } from "../StepFrame/StepFrame";

/** A blank contribution is never saved or presumed, so 0 is how to say there is none. */
const PENSION_CONTRIBUTION_HINT = "Enter 0 if you do not pay into one.";

export interface SavingsDebtStepProps {
  values: OnboardingValues;
  update: (patch: Partial<OnboardingValues>) => void;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
  /** Whether to ask for an answer (its rollout area is open). Every answer by default. */
  isShown?: (field: keyof OnboardingValues) => boolean;
  focusOnMount?: boolean;
  /** The live take-home figure, passed through to the step frame. */
  summary?: ReactNode;
  /** False outside the UK, where the savings question names no ISA. */
  ukRules?: boolean;
}

export const SavingsDebtStep: FC<SavingsDebtStepProps> = ({
  values,
  update,
  onBack,
  onNext,
  onSkip,
  isShown = () => true,
  focusOnMount,
  summary,
  ukRules = true,
}) => {
  return (
    <StepFrame
      description="Ballpark balances are enough to work out your net worth. Leave a box empty if you do not know the figure."
      focusOnMount={focusOnMount}
      summary={summary}
      id="savings"
      onBack={onBack}
      onNext={onNext}
      onSkip={onSkip}
      title="Savings and debt"
    >
      {/* Each answer waits while the area it feeds is not open (rollout flags). */}
      {isShown("cashSavings") ? (
        <FormField id="baseline-savings" label={ukRules ? "Cash and ISA savings" : "Cash savings"}>
          {(field) => (
            <CurrencyInput
              {...controlProps(field)}
              min={0}
              onValueChange={(cashSavings) => update({ cashSavings })}
              placeholder="For example, 5,000"
              value={values.cashSavings}
            />
          )}
        </FormField>
      ) : null}

      {isShown("pensionPot") ? (
        <div className={formFieldRowRecipe()}>
          <FormField id="baseline-pension-pot" label="Pension pot">
            {(field) => (
              <CurrencyInput
                {...controlProps(field)}
                min={0}
                onValueChange={(pensionPot) => update({ pensionPot })}
                placeholder="For example, 15,000"
                value={values.pensionPot}
              />
            )}
          </FormField>
          <FormField
            hint={PENSION_CONTRIBUTION_HINT}
            id="baseline-pension-pct"
            label="Your pension contribution (% of pay before tax)"
          >
            {(field) => (
              <PercentInput
                {...controlProps(field)}
                decimals={1}
                max={50}
                min={0}
                onValueChange={(pensionPercent) => update({ pensionPercent })}
                placeholder="For example, 5"
                value={values.pensionPercent}
              />
            )}
          </FormField>
        </div>
      ) : null}

      {isShown("unsecuredDebt") ? (
        <FormField
          hint="Do not include a mortgage. Enter 0 if you owe nothing on cards or loans."
          id="baseline-debt"
          label="Owed on credit cards and loans"
        >
          {(field) => (
            <CurrencyInput
              {...controlProps(field)}
              min={0}
              onValueChange={(unsecuredDebt) => update({ unsecuredDebt })}
              placeholder="For example, 2,000"
              value={values.unsecuredDebt}
            />
          )}
        </FormField>
      ) : null}
    </StepFrame>
  );
};
