import { SAVINGS } from "@flump/copy/onboarding";
import { CurrencyInput, controlProps, FormField, formFieldRowRecipe, PercentInput } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { STEP_LABELS } from "../../types";
import type { OnboardingValues } from "../../types";
import { StepFrame } from "../StepFrame/StepFrame";

/** A blank contribution is never saved or presumed, so 0 is how to say there is none. */
export interface SavingsDebtStepProps {
  values: OnboardingValues;
  update: (patch: Partial<OnboardingValues>) => void;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
  /** Whether to ask for an answer (its rollout area is open, and it was picked). Every answer by default. */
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
      description={SAVINGS.description}
      focusOnMount={focusOnMount}
      summary={summary}
      id="savings"
      onBack={onBack}
      onNext={onNext}
      onSkip={onSkip}
      title={STEP_LABELS.savings}
    >
      {/* Each answer waits while the area it feeds is not open (rollout flags). */}
      {isShown("cashSavings") ? (
        <FormField
          id="baseline-savings"
          label={ukRules ? SAVINGS.cashLabel : SAVINGS.cashLabelOutsideUk}
        >
          {(field) => (
            <CurrencyInput
              {...controlProps(field)}
              min={0}
              onValueChange={(cashSavings) => update({ cashSavings })}
              placeholder={SAVINGS.cashPlaceholder}
              value={values.cashSavings}
            />
          )}
        </FormField>
      ) : null}

      {isShown("pensionPercent") ? (
        <div className={formFieldRowRecipe()}>
          {isShown("pensionPot") ? (
            <FormField id="baseline-pension-pot" label={SAVINGS.potLabel}>
              {(field) => (
                <CurrencyInput
                  {...controlProps(field)}
                  min={0}
                  onValueChange={(pensionPot) => update({ pensionPot })}
                  placeholder={SAVINGS.potPlaceholder}
                  value={values.pensionPot}
                />
              )}
            </FormField>
          ) : null}
          <FormField
            hint={SAVINGS.percentHint}
            id="baseline-pension-pct"
            label={SAVINGS.percentLabel}
          >
            {(field) => (
              <PercentInput
                {...controlProps(field)}
                decimals={1}
                max={50}
                min={0}
                onValueChange={(pensionPercent) => update({ pensionPercent })}
                placeholder={SAVINGS.percentPlaceholder}
                value={values.pensionPercent}
              />
            )}
          </FormField>
        </div>
      ) : null}

      {isShown("unsecuredDebt") ? (
        <FormField hint={SAVINGS.debtHint} id="baseline-debt" label={SAVINGS.debtLabel}>
          {(field) => (
            <CurrencyInput
              {...controlProps(field)}
              min={0}
              onValueChange={(unsecuredDebt) => update({ unsecuredDebt })}
              placeholder={SAVINGS.debtPlaceholder}
              value={values.unsecuredDebt}
            />
          )}
        </FormField>
      ) : null}
    </StepFrame>
  );
};
