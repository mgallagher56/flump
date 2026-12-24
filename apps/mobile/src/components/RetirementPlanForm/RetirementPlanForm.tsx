import { PLAN_DETAILS } from "@flump/copy/retirement";
import {
  RETIREMENT_FINAL_SALARY_MAX,
  RETIREMENT_SPENDING_STEPS_MAX,
  followSavedPlan,
  isChangedElsewhere,
  retirementFinalSalaryName,
  sendPlanDraft,
  startPlanDraft,
  retirementFormMessage,
  retirementPlanSaveBody,
  retirementSpendingStepName,
  withFinalSalaryAdded,
  withFinalSalaryChanged,
  withSpendingStepAdded,
} from "@flump/finance-engine/retirement";
import type {
  RetirementAccountRow,
  RetirementBudgetLineRow,
  RetirementPlanForm as PlanFormValues,
  RetirementPlanSaveBody,
  RetirementSavedPlanInput,
  RetirementFormRowError,
  RetirementFinalSalaryForm,
  RetirementSpendingStepForm,
  RetirementStatePensionField,
  RetirementTargetMode,
} from "@flump/finance-engine/retirement";
import { useEffect, useMemo, useRef, useState } from "react";
import { Linking, View } from "react-native";
import { OFFLINE_EDITS } from "../../copy/offline";
import { focusScreenReader } from "../../device/focusScreenReader";
import { useShowAnswerInPage } from "../../navigation/showInPage";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CurrencyInput, parseMoneyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput, parsePercentInput } from "../PercentInput/PercentInput";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import type { TextRef } from "../Text/Text";
import { WholeNumberInput, parseWholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { createStyles } from "./RetirementPlanForm.styles";

type LineChoice = "continues" | "stops" | "";

const ROW_CHECK_FIELDS: ReadonlySet<keyof PlanFormValues> = new Set([
  "retirementAge",
  "planToAge",
  "spendingSteps",
  "finalSalaryPensions",
]);

const NO_NOTES: ReadonlyArray<string> = [];

const ONCE_PAID_OPTIONS = [
  { value: "rises", label: PLAN_DETAILS.finalSalaryRises },
  { value: "level", label: PLAN_DETAILS.finalSalaryLevel },
] as const;

export interface RetirementPlanFormProps {
  /** The saved plan that seeds every field when the form mounts (or restarts after a 412). */
  savedPlan: RetirementSavedPlanInput & { updatedAt?: string | null };
  /** Every pension, investment and savings account that can count towards retirement. */
  accounts: ReadonlyArray<RetirementAccountRow>;
  accountsNotes?: ReadonlyArray<string>;
  /** Non-housing spending lines at the person's share, with their share text. */
  budgetLines: ReadonlyArray<RetirementBudgetLineRow>;
  /** A save is running: Save plan says "Saving..." and announces busy. */
  saving?: boolean;
  /** What went wrong with the last save, or null. */
  saveError?: string | null;
  /** The saved confirmation line, cleared as soon as any field changes. */
  saveSuccess?: string | null;
  /**
   * Offline on a phone that keeps changes (11 December 2026): Save plan keeps the change here to
   * send on reconnect, and one line says so.
   */
  savesLater?: boolean;
  /** Offers "Spending that changes with age" (`retirementSpendingByAge`). Defaults to off. */
  offersSpendingSteps?: boolean;
  offersFinalSalary?: boolean;
  /**
   * Called with the engine's validated save body when all four checks pass, and whether something
   * typed here was also changed somewhere else since.
   */
  onSave: (body: RetirementPlanSaveBody, changedElsewhere: boolean) => void | Promise<void>;
  /**
   * Draws its own title and description. Off inside a `CollapsibleSection`, whose header says
   * them (the Retirement screen since the collapsible sections spec, choice E). Defaults to on.
   */
  headed?: boolean;
  /** The State Pension box to type in now, from its card; a new `key` asks again. */
  focusField?: { field: RetirementStatePensionField; key: number } | null;
  /** Defaults to "retirement-plan-form". */
  testID?: string;
}

/**
 * Web's "Your plan details" form (E12 S21 PR C): every field, its helper line, the GOV.UK link,
 * the four checks with web's sentences, joint budget lines at the person's share with their share
 * words, the accounts that count inside a closed drawer (switches in place of web's checkboxes),
 * and "Save plan". All seeding, validation and body building come from `@flump/finance-engine/retirement`.
 */
export function RetirementPlanForm({
  savedPlan,
  accounts,
  accountsNotes = NO_NOTES,
  budgetLines,
  saving = false,
  saveError = null,
  saveSuccess = null,
  savesLater = false,
  offersSpendingSteps = false,
  offersFinalSalary = false,
  onSave,
  headed = true,
  focusField = null,
  testID = "retirement-plan-form",
}: RetirementPlanFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [draft, setDraft] = useState(() => startPlanDraft(savedPlan));
  const form = draft.typed;
  const setForm = (change: (typed: PlanFormValues) => PlanFormValues) =>
    setDraft((prev) => ({ ...prev, typed: change(prev.typed) }));
  const [formError, setFormError] = useState<string | null>(null);
  const [rowError, setRowError] = useState<(RetirementFormRowError & { attempt: number }) | null>(
    null,
  );
  if (draft.savedPlan !== savedPlan) {
    const next = followSavedPlan(draft, savedPlan);
    setDraft(next);
    if (
      next.typed.spendingSteps !== form.spendingSteps ||
      next.typed.finalSalaryPensions !== form.finalSalaryPensions
    ) {
      setRowError(null);
      setFormError(null);
    }
  }
  const [dirtyAfterSave, setDirtyAfterSave] = useState(false);
  const savingRef = useRef(saving);

  useEffect(() => {
    savingRef.current = saving;
  }, [saving]);

  const updateField = <K extends keyof PlanFormValues>(key: K, value: PlanFormValues[K]) => {
    if (rowError && ROW_CHECK_FIELDS.has(key)) {
      setRowError(null);
      setFormError(null);
    }
    setForm((prev) => ({ ...prev, [key]: value }));
    setDirtyAfterSave(true);
  };

  const updateNumberField = (
    key:
      | "retirementAge"
      | "planToAge"
      | "typedTarget"
      | "statePensionAge"
      | "forecast"
      | "qualifyingYears"
      | "lower"
      | "middle"
      | "higher"
      | "inflation",
    value: number | null,
    text: string,
  ) => updateField(key, value === null ? text : String(value));

  const toggleLineStatus = (id: string, status: "continues" | "stops") => {
    setForm((prev) => ({
      ...prev,
      lineStatuses: { ...prev.lineStatuses, [id]: status },
    }));
    setDirtyAfterSave(true);
  };

  const toggleAccount = (id: string, counts: boolean) => {
    setForm((prev) => {
      const next = new Set(prev.excludedAccountIds);
      if (counts) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return { ...prev, excludedAccountIds: [...next] };
    });
    setDirtyAfterSave(true);
  };

  const handleSave = () => {
    if (saving || savingRef.current) {
      return;
    }
    const result = retirementPlanSaveBody(
      form,
      budgetLines.map(({ line }) => line),
      offersSpendingSteps,
      offersFinalSalary,
    );
    if (!result.ok) {
      const row = result.row;
      setFormError(result.error);
      setRowError((prev) => (row ? { ...row, attempt: (prev?.attempt ?? 0) + 1 } : null));
      return;
    }
    setFormError(null);
    setRowError(null);
    setDirtyAfterSave(false);
    savingRef.current = true;
    setDraft((prev) => sendPlanDraft(prev, result.body));
    const pending = onSave(result.body, isChangedElsewhere(draft));
    if (pending instanceof Promise) {
      void pending.finally(() => {
        savingRef.current = false;
      });
    } else {
      savingRef.current = false;
    }
  };

  const errorIn = (list: RetirementFormRowError["list"], key: number) => {
    const wrong = rowError?.list === list && rowError.key === key ? rowError : null;
    return (field: RetirementFormRowError["field"]) => (wrong?.field === field ? wrong : null);
  };
  const setSteps = (steps: Array<RetirementSpendingStepForm>) =>
    updateField("spendingSteps", steps);
  const stepsTitle = useRef<TextRef>(null);
  /** The button just pressed goes, so a screen reader moves to the section's title. */
  const setStepsFromGoneButton = (steps: Array<RetirementSpendingStepForm>) => {
    setSteps(steps);
    focusScreenReader(stepsTitle.current);
  };
  const addStep = () => {
    const next = withSpendingStepAdded(form.spendingSteps);
    (next.length < RETIREMENT_SPENDING_STEPS_MAX ? setSteps : setStepsFromGoneButton)(next);
  };
  const editStep = (key: number, change: Partial<RetirementSpendingStepForm>) =>
    setSteps(form.spendingSteps.map((step) => (step.key === key ? { ...step, ...change } : step)));

  const setPensions = (pensions: Array<RetirementFinalSalaryForm>) =>
    updateField("finalSalaryPensions", pensions);
  const pensionsTitle = useRef<TextRef>(null);
  const setPensionsFromGoneButton = (pensions: Array<RetirementFinalSalaryForm>) => {
    setPensions(pensions);
    focusScreenReader(pensionsTitle.current);
  };
  const addPension = () => {
    const next = withFinalSalaryAdded(form.finalSalaryPensions);
    (next.length < RETIREMENT_FINAL_SALARY_MAX ? setPensions : setPensionsFromGoneButton)(next);
  };
  const editPension = (key: number, change: Partial<RetirementFinalSalaryForm>) =>
    setPensions(withFinalSalaryChanged(form.finalSalaryPensions, key, change));

  const excluded = new Set(form.excludedAccountIds);
  const message = retirementFormMessage({ formError, saveError, saveSuccess, dirtyAfterSave });
  const answerRef = useShowAnswerInPage(saveError ?? message.status);

  const targetOptions: ReadonlyArray<{ value: RetirementTargetMode; label: string }> = [
    { value: "typed", label: PLAN_DETAILS.typedTarget },
    { value: "budget", label: PLAN_DETAILS.budgetTarget },
  ];
  const lineOptions: ReadonlyArray<{ value: LineChoice; label: string }> = [
    { value: "continues", label: PLAN_DETAILS.continues },
    { value: "stops", label: PLAN_DETAILS.stops },
  ];
  const rateFields = [
    {
      key: "lower" as const,
      id: "growth-lower",
      label: PLAN_DETAILS.lower,
      allowNegative: false,
    },
    {
      key: "middle" as const,
      id: "growth-middle",
      label: PLAN_DETAILS.middle,
      allowNegative: false,
    },
    {
      key: "higher" as const,
      id: "growth-higher",
      label: PLAN_DETAILS.higher,
      allowNegative: false,
    },
    {
      key: "inflation" as const,
      id: "inflation",
      label: PLAN_DETAILS.inflation,
      allowNegative: true,
    },
  ];

  return (
    <View style={styles.base} testID={testID}>
      {headed ? (
        <>
          <Text accessibilityRole="header" textStyle="heading.sm">
            {PLAN_DETAILS.title}
          </Text>
          <Text color="secondary">{PLAN_DETAILS.description}</Text>
        </>
      ) : null}
      {savesLater ? (
        <InlineAlert tone="info" message={OFFLINE_EDITS.formNote} testID={`${testID}-later`} />
      ) : null}

      <FormField label={PLAN_DETAILS.retirementAge}>
        <WholeNumberInput
          value={parseWholeNumberInput(form.retirementAge)}
          onValueChange={(value, text) => updateNumberField("retirementAge", value, text)}
          accessibilityLabel={PLAN_DETAILS.retirementAge}
          testID={`${testID}-retirement-age`}
        />
      </FormField>

      <FormField label={PLAN_DETAILS.planToAge}>
        <WholeNumberInput
          value={parseWholeNumberInput(form.planToAge)}
          onValueChange={(value, text) => updateNumberField("planToAge", value, text)}
          prefix={PLAN_DETAILS.planToAgePrefix}
          accessibilityLabel={`${PLAN_DETAILS.planToAge} ${PLAN_DETAILS.planToAgePrefix}`}
          testID={`${testID}-plan-to-age`}
        />
      </FormField>

      <View style={styles.group}>
        <OptionList
          variant="segmented"
          label={PLAN_DETAILS.target}
          options={targetOptions}
          value={form.targetMode}
          onChange={(next) => updateField("targetMode", next)}
          testID={`${testID}-target-mode`}
        />
        {form.targetMode === "typed" ? (
          <CurrencyInput
            value={parseMoneyInput(form.typedTarget)}
            onValueChange={(value, text) => updateNumberField("typedTarget", value, text)}
            accessibilityLabel={PLAN_DETAILS.typedTargetAriaLabel}
            accessibilityHint={PLAN_DETAILS.targetNote}
            testID={`${testID}-typed-target`}
          />
        ) : (
          <View style={styles.budgetList} testID={`${testID}-budget-lines`}>
            {budgetLines.length === 0 ? (
              <Text color="secondary" testID={`${testID}-no-budget-lines`}>
                {PLAN_DETAILS.noBudgetLines}
              </Text>
            ) : (
              budgetLines.map(({ line, amountText }) => {
                const status = form.lineStatuses[line.id] ?? "continues";
                const choice: LineChoice = typeof status === "string" ? status : "";
                return (
                  <View
                    key={line.id}
                    style={styles.budgetLine}
                    testID={`${testID}-budget-line-${line.id}`}
                  >
                    <View style={styles.budgetLineHeader}>
                      <Text textStyle="label.md">{line.name}</Text>
                      <Text
                        textStyle="body.sm"
                        color="secondary"
                        tabular
                        testID={`${testID}-budget-line-amount-${line.id}`}
                      >
                        {amountText}
                      </Text>
                    </View>
                    {line.endsByRetirement ? (
                      <Text textStyle="body.sm" color="secondary">
                        {PLAN_DETAILS.endsByRetirement}
                      </Text>
                    ) : (
                      <OptionList
                        variant="segmented"
                        label={line.name}
                        labelHidden
                        options={lineOptions}
                        value={choice}
                        onChange={(next) => {
                          if (next === "continues" || next === "stops") {
                            toggleLineStatus(line.id, next);
                          }
                        }}
                        testID={`${testID}-budget-line-status-${line.id}`}
                      />
                    )}
                  </View>
                );
              })
            )}
          </View>
        )}
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-target-note`}>
          {form.targetMode === "typed" ? PLAN_DETAILS.targetNote : PLAN_DETAILS.budgetTargetNote}
        </Text>
      </View>

      {offersSpendingSteps ? (
        <View style={styles.group} testID={`${testID}-spending-steps`}>
          <Text ref={stepsTitle} textStyle="label.md">
            {PLAN_DETAILS.spendingSteps}
          </Text>
          <Text textStyle="body.sm" color="secondary">
            {form.targetMode === "budget"
              ? `${PLAN_DETAILS.spendingStepsHelper} ${PLAN_DETAILS.spendingStepsHousing}`
              : PLAN_DETAILS.spendingStepsHelper}
          </Text>
          {form.spendingSteps.map((step, index) => {
            const name = retirementSpendingStepName(index);
            const wrong = errorIn("spendingSteps", step.key);
            const wrongAge = wrong("fromAge");
            const wrongAmount = wrong("yearlyAmount");
            const id = `${testID}-spending-step-${index + 1}`;
            return (
              <View key={step.key} style={styles.spendingStep} testID={id}>
                <Text textStyle="label.md">{name}</Text>
                <FormField label={PLAN_DETAILS.spendingFromAge} error={wrongAge?.error}>
                  <WholeNumberInput
                    value={parseWholeNumberInput(step.fromAge)}
                    onValueChange={(value, text) =>
                      editStep(step.key, { fromAge: value === null ? text : String(value) })
                    }
                    accessibilityLabel={`${name}, ${PLAN_DETAILS.spendingFromAge}`}
                    focusRequest={wrongAge?.attempt}
                    testID={`${id}-age`}
                  />
                </FormField>
                <FormField label={PLAN_DETAILS.spendingYearly} error={wrongAmount?.error}>
                  <CurrencyInput
                    value={parseMoneyInput(step.yearlyAmount)}
                    onValueChange={(value, text) =>
                      editStep(step.key, { yearlyAmount: value === null ? text : String(value) })
                    }
                    accessibilityLabel={`${name}, ${PLAN_DETAILS.spendingYearly}`}
                    focusRequest={wrongAmount?.attempt}
                    testID={`${id}-amount`}
                  />
                </FormField>
                <Button
                  label={PLAN_DETAILS.removeSpendingStep}
                  accessibilityLabel={`${PLAN_DETAILS.removeSpendingStep} ${name.toLowerCase()}`}
                  variant="ghost"
                  size="sm"
                  style={styles.link}
                  testID={`${id}-remove`}
                  onPress={() =>
                    setStepsFromGoneButton(form.spendingSteps.filter((s) => s.key !== step.key))
                  }
                />
              </View>
            );
          })}
          {form.spendingSteps.length < RETIREMENT_SPENDING_STEPS_MAX ? (
            <Button
              label={PLAN_DETAILS.addSpendingStep}
              icon="plus"
              variant="secondary"
              size="sm"
              style={styles.link}
              testID={`${testID}-add-spending-step`}
              onPress={addStep}
            />
          ) : null}
        </View>
      ) : null}

      <FormField label={PLAN_DETAILS.statePensionAge}>
        <WholeNumberInput
          value={parseWholeNumberInput(form.statePensionAge)}
          onValueChange={(value, text) => updateNumberField("statePensionAge", value, text)}
          accessibilityLabel={PLAN_DETAILS.statePensionAge}
          focusRequest={focusField?.field === "statePensionAge" ? focusField.key : undefined}
          testID={`${testID}-state-pension-age`}
        />
      </FormField>
      <Button
        label={PLAN_DETAILS.statePensionAgeLink}
        variant="link"
        size="sm"
        accessibilityRole="link"
        style={styles.link}
        testID={`${testID}-gov-uk`}
        onPress={() => void Linking.openURL(PLAN_DETAILS.statePensionAgeUrl)}
      />

      <FormField label={PLAN_DETAILS.forecast}>
        <CurrencyInput
          value={parseMoneyInput(form.forecast)}
          onValueChange={(value, text) => updateNumberField("forecast", value, text)}
          accessibilityLabel={PLAN_DETAILS.forecast}
          focusRequest={focusField?.field === "forecast" ? focusField.key : undefined}
          testID={`${testID}-sp-forecast`}
        />
      </FormField>

      <FormField label={PLAN_DETAILS.qualifyingYears}>
        <WholeNumberInput
          value={parseWholeNumberInput(form.qualifyingYears)}
          onValueChange={(value, text) => updateNumberField("qualifyingYears", value, text)}
          accessibilityLabel={PLAN_DETAILS.qualifyingYears}
          testID={`${testID}-sp-years`}
        />
      </FormField>

      {offersFinalSalary ? (
        <View style={styles.group} testID={`${testID}-final-salary`}>
          <Text ref={pensionsTitle} textStyle="label.md">
            {PLAN_DETAILS.finalSalary}
          </Text>
          <Text textStyle="body.sm" color="secondary">
            {PLAN_DETAILS.finalSalaryHelper}
          </Text>
          {form.finalSalaryPensions.map((pension, index) => {
            const name = retirementFinalSalaryName(index);
            const wrong = errorIn("finalSalaryPensions", pension.key);
            const wrongAge = wrong("fromAge");
            const wrongAmount = wrong("yearlyAmount");
            const wrongChoice = wrong("risesWithPrices");
            const id = `${testID}-final-salary-${index + 1}`;
            return (
              <View key={pension.key} style={styles.spendingStep} testID={id}>
                <Text textStyle="label.md">{name}</Text>
                <FormField
                  label={PLAN_DETAILS.finalSalaryAmount}
                  hint={PLAN_DETAILS.finalSalaryAmountHelper}
                  error={wrongAmount?.error}
                >
                  <CurrencyInput
                    value={parseMoneyInput(pension.yearlyAmount)}
                    onValueChange={(value, text) =>
                      editPension(pension.key, {
                        yearlyAmount: value === null ? text : String(value),
                      })
                    }
                    accessibilityLabel={`${name}, ${PLAN_DETAILS.finalSalaryAmount}`}
                    focusRequest={wrongAmount?.attempt}
                    testID={`${id}-amount`}
                  />
                </FormField>
                <FormField
                  label={PLAN_DETAILS.finalSalaryFromAge}
                  hint={PLAN_DETAILS.finalSalaryFromAgeHelper}
                  error={wrongAge?.error}
                >
                  <WholeNumberInput
                    value={parseWholeNumberInput(pension.fromAge)}
                    onValueChange={(value, text) =>
                      editPension(pension.key, { fromAge: value === null ? text : String(value) })
                    }
                    accessibilityLabel={`${name}, ${PLAN_DETAILS.finalSalaryFromAge}`}
                    focusRequest={wrongAge?.attempt}
                    testID={`${id}-age`}
                  />
                </FormField>
                <OptionList
                  label={PLAN_DETAILS.finalSalaryOncePaid}
                  hint={PLAN_DETAILS.finalSalaryOncePaidHelper}
                  options={ONCE_PAID_OPTIONS}
                  value={
                    pension.risesWithPrices === null
                      ? null
                      : pension.risesWithPrices
                        ? "rises"
                        : "level"
                  }
                  onChange={(next) =>
                    editPension(pension.key, { risesWithPrices: next === "rises" })
                  }
                  testID={`${id}-once-paid`}
                />
                {wrongChoice ? (
                  <Text textStyle="body.sm" color="danger" accessibilityLiveRegion="polite">
                    {wrongChoice.error}
                  </Text>
                ) : null}
                <Switch
                  label={PLAN_DETAILS.finalSalaryFromPay}
                  value={pension.paidFromSalary}
                  onValueChange={(paidFromSalary) => editPension(pension.key, { paidFromSalary })}
                  testID={`${id}-from-pay`}
                />
                <Button
                  label={PLAN_DETAILS.removeSpendingStep}
                  accessibilityLabel={`${PLAN_DETAILS.removeSpendingStep} ${name.toLowerCase()}`}
                  variant="ghost"
                  size="sm"
                  style={styles.link}
                  testID={`${id}-remove`}
                  onPress={() =>
                    setPensionsFromGoneButton(
                      form.finalSalaryPensions.filter((p) => p.key !== pension.key),
                    )
                  }
                />
              </View>
            );
          })}
          {form.finalSalaryPensions.length < RETIREMENT_FINAL_SALARY_MAX ? (
            <Button
              label={PLAN_DETAILS.addFinalSalary}
              variant="secondary"
              size="sm"
              style={styles.link}
              testID={`${testID}-add-final-salary`}
              onPress={addPension}
            />
          ) : null}
        </View>
      ) : null}

      <View style={styles.group}>
        <Text textStyle="label.md">{PLAN_DETAILS.growth}</Text>
        {rateFields.map(({ key, id, label, allowNegative }) => (
          <FormField key={key} label={label}>
            <PercentInput
              value={parsePercentInput(form[key], 2, allowNegative)}
              decimals={2}
              allowNegative={allowNegative}
              onValueChange={(value, text) => updateNumberField(key, value, text)}
              accessibilityLabel={label}
              testID={`${testID}-${id}`}
            />
          </FormField>
        ))}
      </View>

      <CollapsibleDrawer
        label={PLAN_DETAILS.accounts}
        openLabel={PLAN_DETAILS.accounts}
        testID={`${testID}-accounts`}
      >
        {accounts.length === 0 ? (
          <Text color="secondary" testID={`${testID}-no-accounts`}>
            {PLAN_DETAILS.noAccounts}
          </Text>
        ) : (
          <View style={styles.accountsList}>
            {accounts.map((account) => (
              <Switch
                key={account.id}
                label={account.label}
                hint={account.hint}
                value={!excluded.has(account.id)}
                onValueChange={(counts) => toggleAccount(account.id, counts)}
                testID={`${testID}-account-${account.id}`}
              />
            ))}
          </View>
        )}
        {accountsNotes.map((note) => (
          <Text key={note} textStyle="body.sm" color="secondary" testID={`${testID}-accounts-note`}>
            {note}
          </Text>
        ))}
      </CollapsibleDrawer>

      <View ref={answerRef} style={styles.answer} testID={`${testID}-answer`}>
        {message.alert ? <InlineAlert message={message.alert} testID={`${testID}-alert`} /> : null}

        {message.status ? (
          <InlineAlert tone="info" message={message.status} testID={`${testID}-status`} />
        ) : null}

        <Button
          label={saving ? PLAN_DETAILS.saving : PLAN_DETAILS.save}
          variant="primary"
          pending={saving}
          disabled={saving}
          testID={`${testID}-save`}
          onPress={handleSave}
        />
      </View>
    </View>
  );
}
