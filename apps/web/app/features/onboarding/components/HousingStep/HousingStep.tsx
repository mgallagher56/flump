import { COST_FIELD, HOUSING } from "@flump/copy/onboarding";
import { CurrencyInput, controlProps, FormField, RadioCardGroup } from "@repo/ui";
import type { FC, ReactNode } from "react";
import { HomeEquityLine } from "~/features/mortgage/components/HomeEquityLine/HomeEquityLine";
import { HOUSING_STATUS_OPTIONS } from "~/features/settings/profileOptions";
import { optionValue } from "~/utils/optionValue";
import { ownsHome, STEP_LABELS } from "../../types";
import type { HousingStatus, OnboardingValues } from "../../types";
import { StepFrame } from "../StepFrame/StepFrame";
import { housingStepRecipe } from "./HousingStep.styles";

/** Four answers with equal weight, in a fixed order. None is picked until the person picks one. */
const HOUSING_OPTIONS: ReadonlyArray<{ value: HousingStatus; label: string }> =
  HOUSING_STATUS_OPTIONS;

/** The monthly amount's label for each answer that has one. Own with no mortgage has none. */
export interface HousingStepProps {
  values: OnboardingValues;
  update: (patch: Partial<OnboardingValues>) => void;
  setHousingStatus: (status: HousingStatus) => void;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
  /** Whether to ask for an answer (its rollout area is open). Every answer by default. */
  isShown?: (field: keyof OnboardingValues) => boolean;
  focusOnMount?: boolean;
  /** The live take-home figure, passed through to the step frame. */
  summary?: ReactNode;
}

export const HousingStep: FC<HousingStepProps> = ({
  values,
  update,
  setHousingStatus,
  onBack,
  onNext,
  onSkip,
  isShown = () => true,
  focusOnMount,
  summary,
}) => {
  const classes = housingStepRecipe();
  const status = values.housingStatus;
  const costField = status && isShown("monthlyHousingCost") ? COST_FIELD[status] : undefined;
  // The home's value and mortgage feed Mortgage; they wait while that area is not open.
  const asksHome = ownsHome(status) && isShown("propertyValue");
  return (
    <StepFrame
      description={HOUSING.description}
      focusOnMount={focusOnMount}
      summary={summary}
      id="housing"
      onBack={onBack}
      onNext={onNext}
      onSkip={onSkip}
      title={STEP_LABELS.housing}
    >
      {isShown("housingStatus") ? (
        <RadioCardGroup
          id="onboarding-housing"
          legend={HOUSING.legend}
          name="onboarding-housing"
          onValueChange={(next) => {
            const housing = optionValue(HOUSING_OPTIONS, next);
            if (housing) {
              setHousingStatus(housing);
            }
          }}
          options={HOUSING_OPTIONS}
          value={status ?? ""}
        />
      ) : null}

      {costField ? (
        <FormField hint={costField.hint} id="baseline-housing-cost" label={costField.label}>
          {(field) => (
            <CurrencyInput
              {...controlProps(field)}
              min={0}
              onValueChange={(monthlyHousingCost) => update({ monthlyHousingCost })}
              placeholder={HOUSING.costPlaceholder}
              value={values.monthlyHousingCost}
            />
          )}
        </FormField>
      ) : null}

      {asksHome ? (
        <div className={classes.pair}>
          <FormField id="baseline-property-val" label={HOUSING.homeValueLabel}>
            {(field) => (
              <CurrencyInput
                {...controlProps(field)}
                min={0}
                onValueChange={(propertyValue) => update({ propertyValue })}
                placeholder={HOUSING.homeValuePlaceholder}
                value={values.propertyValue}
              />
            )}
          </FormField>
          {status === "mortgage" ? (
            <FormField id="baseline-mortgage-bal" label={HOUSING.mortgageLabel}>
              {(field) => (
                <CurrencyInput
                  {...controlProps(field)}
                  min={0}
                  onValueChange={(mortgageBalance) => update({ mortgageBalance })}
                  placeholder={HOUSING.mortgagePlaceholder}
                  value={values.mortgageBalance}
                />
              )}
            </FormField>
          ) : null}
        </div>
      ) : null}

      {/* Onboarding asks no share, so the equity is the whole home's. */}
      {asksHome ? (
        <HomeEquityLine
          homeValue={values.propertyValue}
          mortgageBalance={status === "mortgage" ? values.mortgageBalance : null}
        />
      ) : null}

      {isShown("monthlyOtherOutgoings") ? (
        <FormField
          hint={HOUSING.otherHint}
          id="baseline-other-outgoings"
          label={HOUSING.otherLabel}
        >
          {(field) => (
            <CurrencyInput
              {...controlProps(field)}
              min={0}
              onValueChange={(monthlyOtherOutgoings) => update({ monthlyOtherOutgoings })}
              placeholder={HOUSING.otherPlaceholder}
              value={values.monthlyOtherOutgoings}
            />
          )}
        </FormField>
      ) : null}
    </StepFrame>
  );
};
