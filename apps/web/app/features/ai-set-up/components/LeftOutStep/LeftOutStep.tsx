import type { LeftOutAnswer } from "@flump/api-contract";
import { AI_SET_UP, savedFiguresLine } from "@flump/copy/aiSetUp";
import { INCOME, REGION_OPTIONS } from "@flump/copy/onboarding";
import type { ImportBatch } from "@flump/finance-engine/imports";
import { NO_LEFT_OUT_VALUES } from "@flump/finance-engine/onboarding";
import type { LeftOutValues } from "@flump/finance-engine/onboarding";
import {
  Button,
  controlProps,
  CurrencyInput,
  FormField,
  Icon,
  InlineAlert,
  RadioCardGroup,
  WholeNumberInput,
} from "@repo/ui";
import { Check } from "lucide-react";
import type { FC } from "react";
import { AGE_ERROR, AGE_MAX, AGE_MIN, isInvalidAge } from "~/features/onboarding/age";
import { optionValue } from "~/utils/optionValue";
import { AiSetUpFrame } from "../AiSetUpFrame/AiSetUpFrame";
import type { AiSetUpScreenProps } from "../AiSetUpFrame/AiSetUpFrame";
import { TwoLines } from "../TwoLines/TwoLines";
import { leftOutStep } from "./LeftOutStep.styles";

export interface LeftOutStepProps extends AiSetUpScreenProps {
  batch: Pick<ImportBatch, "counts">;
  leftOut: ReadonlyArray<LeftOutAnswer>;
  ukRules: boolean;
  isSaving: boolean;
  error: string | null;
  typed: LeftOutValues;
  onType: (typed: LeftOutValues) => void;
  onFinish: (typed: LeftOutValues) => void;
}

const COPY = AI_SET_UP.finish;
const AGE_ID = "left-out-age";

export const LeftOutStep: FC<LeftOutStepProps> = ({
  batch,
  leftOut,
  ukRules,
  isSaving,
  error,
  typed,
  onType,
  onFinish,
  ...frame
}) => {
  const classes = leftOutStep();
  const update = (change: Partial<LeftOutValues>) => onType({ ...typed, ...change });
  const isAgeWrong = isInvalidAge(typed.age);
  const { counts } = batch;
  const saved = savedFiguresLine({
    accounts: counts.accounts ?? 0,
    balances: (counts.new ?? 0) + (counts.overwrite ?? 0),
    other: counts.changes?.saved ?? 0,
  });
  const hasQuestions = leftOut.length > 0;
  const description = ukRules ? COPY.description : COPY.descriptionOutsideUk;

  const finish = () => {
    if (isAgeWrong) {
      document.getElementById(AGE_ID)?.focus();
      return;
    }
    onFinish(typed);
  };

  return (
    <AiSetUpFrame
      {...frame}
      description={hasQuestions ? description : COPY.nothingLeft}
      title={hasQuestions ? COPY.title : COPY.saved}
    >
      {hasQuestions || saved ? (
        <div className={classes.saved} data-testid="ai-set-up-saved" id="ai-set-up-saved">
          <span aria-hidden="true" className={classes.tick}>
            <Icon icon={Check} size="sm" />
          </span>
          <TwoLines line={saved} title={hasQuestions ? COPY.saved : undefined} />
        </div>
      ) : null}
      <form
        className={classes.sheet}
        data-testid="ai-set-up-left-out"
        id="ai-set-up-left-out"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          finish();
        }}
      >
        {hasQuestions ? (
          <div className={classes.paper}>
            {leftOut.includes("salary") ? (
              <FormField id="left-out-salary" label={INCOME.grossLabel}>
                {(field) => (
                  <CurrencyInput
                    {...controlProps(field)}
                    min={0}
                    onValueChange={(grossSalary) => update({ grossSalary })}
                    value={typed.grossSalary}
                  />
                )}
              </FormField>
            ) : null}
            {leftOut.includes("takeHome") ? (
              <FormField id="left-out-take-home" label={INCOME.takeHomeLabel}>
                {(field) => (
                  <CurrencyInput
                    {...controlProps(field)}
                    min={0}
                    onValueChange={(monthlyTakeHome) => update({ monthlyTakeHome })}
                    value={typed.monthlyTakeHome}
                  />
                )}
              </FormField>
            ) : null}
            {leftOut.includes("region") ? (
              <RadioCardGroup
                hint={INCOME.regionHint}
                id="left-out-region"
                legend={INCOME.regionLabel}
                name="left-out-region"
                onValueChange={(value) =>
                  update({ taxRegion: optionValue(REGION_OPTIONS, value) ?? null })
                }
                options={REGION_OPTIONS}
                value={typed.taxRegion ?? ""}
              />
            ) : null}
            {leftOut.includes("age") ? (
              <FormField
                error={isAgeWrong ? AGE_ERROR : undefined}
                id={AGE_ID}
                label={INCOME.ageLabel}
              >
                {(field) => (
                  <WholeNumberInput
                    {...controlProps(field)}
                    max={AGE_MAX}
                    min={AGE_MIN}
                    onValueChange={(age) => update({ age })}
                    placeholder={INCOME.agePlaceholder}
                    value={typed.age}
                  />
                )}
              </FormField>
            ) : null}
          </div>
        ) : null}
        <div className={hasQuestions ? classes.stub : classes.alone}>
          {hasQuestions ? (
            <>
              <span aria-hidden="true" className={classes.notchStart} />
              <span aria-hidden="true" className={classes.notchEnd} />
            </>
          ) : null}
          {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
          <div className={classes.buttons}>
            {hasQuestions ? (
              <Button
                data-testid="ai-set-up-skip"
                disabled={isSaving}
                id="ai-set-up-skip"
                onClick={() => onFinish(NO_LEFT_OUT_VALUES)}
                type="button"
                variant="outline"
              >
                {COPY.skip}
              </Button>
            ) : null}
            <Button
              className={classes.finish}
              data-testid="ai-set-up-finish"
              id="ai-set-up-finish"
              pending={isSaving}
              type="submit"
            >
              {COPY.finish}
            </Button>
          </div>
        </div>
      </form>
    </AiSetUpFrame>
  );
};
