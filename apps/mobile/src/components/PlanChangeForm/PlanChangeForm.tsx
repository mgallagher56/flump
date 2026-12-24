import { FIX_FIELDS } from "@flump/copy/accountForms";
import { categoryLabel, DATES, EDITOR, FREQUENCY_OPTIONS } from "@flump/copy/budget";
import {
  PLAN_A_CHANGE,
  PLAN_FORM,
  PLAN_FORM_PROBLEM,
  PLAN_STARTER_NAME,
} from "@flump/copy/planAChange";
import { MAX_BUDGET_NAME_LENGTH } from "@flump/finance-engine/budget-dates";
import { bigCostTotal, planFormProblems } from "@flump/finance-engine/plans";
import type {
  PlanChange,
  PlanDraftField,
  PlanFrequency,
  PlanStarter,
  PlanStarterDraft,
} from "@flump/finance-engine/plans";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { defaultEssential } from "../../features/budget/budgetModel";
import { budgetAmountProblem } from "../../features/budget/entryRequests";
import { planLineKey } from "../../features/budget/plans/planDrafts";
import type { PlanLineChoice, PlanLineChoices } from "../../features/budget/plans/planDrafts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetMonthField } from "../BudgetMonthField/BudgetMonthField";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput } from "../PercentInput/PercentInput";
import { SelectField } from "../SelectField/SelectField";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { TickBox } from "../TickBox/TickBox";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { createStyles } from "./PlanChangeForm.styles";

export interface PlanChangeFormProps {
  draft: PlanStarterDraft;
  onChange: (draft: PlanStarterDraft) => void;
  lines: PlanLineChoices;
  categories: ReadonlyArray<string>;
  thisMonth: string;
  editing?: PlanChange | null;
  noRoom?: boolean;
  onSubmit: () => void;
  onInvalid?: () => void;
  onCancel: () => void;
  testID?: string;
}

type AmountField = Extract<PlanDraftField, "amount" | "monthly" | "value">;

interface PartProps<S extends PlanStarter> {
  draft: Extract<PlanStarterDraft, { starter: S }>;
  form: {
    onChange: (draft: PlanStarterDraft) => void;
    lines: PlanLineChoices;
    categories: ReadonlyArray<string>;
    thisMonth: string;
    errorOf: (field: PlanDraftField) => string | null;
    onTyped: (field: AmountField, problem: string | null) => void;
    testID: string;
  };
}

type Form = PartProps<PlanStarter>["form"];
type DatedDraft = Exclude<PlanStarterDraft, { starter: "bigCost" }>;

const INCOME = "income";

const isAmount = (field: PlanDraftField): field is AmountField =>
  field === "amount" || field === "monthly" || field === "value";

export function PlanChangeForm({
  draft,
  onChange,
  lines,
  categories,
  thisMonth,
  editing = null,
  noRoom = false,
  onSubmit,
  onInvalid,
  onCancel,
  testID = "plan-change-form",
}: PlanChangeFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [tried, setTried] = useState(false);
  const [unread, setUnread] = useState<Readonly<Partial<Record<AmountField, string>>>>({});
  const problems = planFormProblems(draft, { thisMonth, editing });
  const unreadOf = (field: PlanDraftField) => (isAmount(field) ? unread[field] : undefined);
  const wrong = problems.length > 0 || Object.values(unread).some(Boolean);
  const form: Form = {
    onChange,
    lines,
    categories,
    thisMonth,
    errorOf: (field) =>
      tried
        ? (unreadOf(field) ?? (problems.includes(field) ? PLAN_FORM_PROBLEM[field] : null))
        : null,
    onTyped: (field, problem) => setUnread((was) => ({ ...was, [field]: problem ?? undefined })),
    testID,
  };
  const submit = () => {
    setTried(true);
    if (wrong) {
      onInvalid?.();
    } else {
      onSubmit();
    }
  };
  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {PLAN_STARTER_NAME[draft.starter]}
      </Text>
      {tried && wrong ? (
        <InlineAlert haptic={false} message={FIX_FIELDS} testID={`${testID}-fix`} />
      ) : null}
      <Questions draft={draft} form={form} />
      {noRoom ? (
        <InlineAlert tone="info" message={PLAN_A_CHANGE.full} testID={`${testID}-full`} />
      ) : null}
      <View style={styles.actions}>
        <Button
          label={editing ? PLAN_FORM.update : PLAN_FORM.add}
          testID={`${testID}-submit`}
          onPress={submit}
        />
        <Button
          label={PLAN_FORM.cancel}
          variant="ghost"
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}

function Questions({ draft, form }: { draft: PlanStarterDraft; form: Form }) {
  switch (draft.starter) {
    case "bigCost":
      return <BigCost draft={draft} form={form} />;
    case "lowerPay":
      return <LowerPay draft={draft} form={form} />;
    case "incomeStopped":
      return <IncomeStopped draft={draft} form={form} />;
    case "costUp":
      return <CostUp draft={draft} form={form} />;
    case "addLine":
      return <AddLine draft={draft} form={form} />;
    case "changeLine":
      return <ChangeLine draft={draft} form={form} />;
    case "stopLine":
      return <StopLine draft={draft} form={form} />;
  }
}

function BigCost({ draft, form }: PartProps<"bigCost">) {
  const total = bigCostTotal(draft);
  const { testID, errorOf, onChange, onTyped } = form;
  return (
    <>
      <NameField
        label={PLAN_FORM.costName}
        value={draft.name}
        form={form}
        onChange={(name) => onChange({ ...draft, name })}
      />
      <MonthField
        label={PLAN_FORM.costMonth}
        field="from"
        value={draft.month}
        form={form}
        onChange={(month) => onChange({ ...draft, month })}
      />
      <Choice
        label={PLAN_FORM.way}
        options={[
          { value: "once", label: PLAN_FORM.wayOnce },
          { value: "monthly", label: PLAN_FORM.wayMonthly },
        ]}
        value={draft.way}
        error={errorOf("way")}
        onChange={(way) => {
          onTyped("amount", null);
          onTyped("monthly", null);
          onChange({ ...draft, way, amount: null, monthly: null, payments: null });
        }}
        testID={`${testID}-way`}
      />
      {draft.way === null ? null : (
        <AmountField
          key={draft.way}
          label={draft.way === "once" ? PLAN_FORM.cost : PLAN_FORM.paidNow}
          field="amount"
          value={draft.amount}
          form={form}
          onChange={(amount) => onChange({ ...draft, amount })}
        />
      )}
      {draft.way === "monthly" ? (
        <>
          <AmountField
            label={PLAN_FORM.monthly}
            field="monthly"
            value={draft.monthly}
            form={form}
            onChange={(monthly) => onChange({ ...draft, monthly })}
          />
          <FormField label={PLAN_FORM.payments} error={errorOf("payments")}>
            <WholeNumberInput
              value={draft.payments}
              onValueChange={(payments) => onChange({ ...draft, payments })}
              accessibilityLabel={PLAN_FORM.payments}
              testID={`${testID}-payments`}
            />
          </FormField>
          {total === null ? null : (
            <View testID={`${testID}-total`}>
              <Text textStyle="label.md" tabular>
                {PLAN_FORM.totalPaid(total)}
              </Text>
              <Text textStyle="body.sm" color="secondary">
                {PLAN_FORM.totalHint}
              </Text>
            </View>
          )}
        </>
      ) : null}
    </>
  );
}

function LowerPay({ draft, form }: PartProps<"lowerPay">) {
  const { lines, testID, errorOf, onChange } = form;
  const pay = lines.income.filter(({ oneOff }) => !oneOff);
  return (
    <>
      {pay.length === 0 ? <NoIncome testID={testID} /> : null}
      <Choice
        label={PLAN_FORM.payLine}
        options={withPicked(pay, draft.line).map(({ key, name }) => ({
          value: key,
          label: name,
        }))}
        value={draft.line && planLineKey(draft.line.ref)}
        error={errorOf("line")}
        onChange={(key) => onChange({ ...draft, line: pickedLine(pay, key) })}
        testID={`${testID}-line`}
      />
      <AmountField
        label={PLAN_FORM.lowerPayAmount}
        hint={PLAN_FORM.lowerPayHint}
        field="amount"
        value={draft.amount}
        form={form}
        onChange={(amount) => onChange({ ...draft, amount })}
      />
      <Months draft={draft} form={form} />
    </>
  );
}

function IncomeStopped({ draft, form }: PartProps<"incomeStopped">) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { lines, testID, errorOf, onChange } = form;
  const ticked = new Set(draft.lines.map(({ ref }) => planLineKey(ref)));
  return (
    <>
      {lines.income.length === 0 ? <NoIncome testID={testID} /> : null}
      <FormField label={PLAN_FORM.incomeLines} error={errorOf("line")}>
        <View style={styles.lines}>
          {lines.income.map((line) => (
            <TickBox
              key={line.key}
              label={line.name}
              checked={ticked.has(line.key)}
              onChange={(next) =>
                onChange({
                  ...draft,
                  lines: next
                    ? [...draft.lines, { ref: line.ref, name: line.name }]
                    : draft.lines.filter(({ ref }) => planLineKey(ref) !== line.key),
                })
              }
              testID={`${testID}-line-${line.key}`}
            />
          ))}
        </View>
      </FormField>
      <AmountField
        label={PLAN_FORM.stillIn}
        hint={PLAN_FORM.stillInHint}
        field="amount"
        value={draft.stillIn}
        form={form}
        onChange={(stillIn) => onChange({ ...draft, stillIn })}
      />
      <Months draft={draft} form={form} />
    </>
  );
}

function CostUp({ draft, form }: PartProps<"costUp">) {
  const { lines, testID, errorOf, onChange, onTyped } = form;
  const line = lines.spending.find(({ key }) => key === keyOf(draft));
  return (
    <>
      <LineField
        choices={lines.spending}
        draft={draft}
        form={form}
        onPick={(picked) =>
          onChange({ ...draft, line: picked, frequency: picked?.frequency ?? draft.frequency })
        }
      />
      <Choice
        label={PLAN_FORM.by}
        variant="segmented"
        options={[
          { value: "amount", label: PLAN_FORM.byAmount },
          { value: "percent", label: PLAN_FORM.byPercent },
        ]}
        value={draft.by}
        onChange={(by) => {
          onTyped("value", null);
          onChange({ ...draft, by, value: null });
        }}
        testID={`${testID}-by`}
      />
      {draft.by === "percent" ? (
        <FormField
          label={PLAN_FORM.percent}
          hint={PLAN_FORM.percentHint(draft.from)}
          error={errorOf("value")}
        >
          <PercentInput
            value={draft.value}
            onValueChange={(value) => onChange({ ...draft, value })}
            accessibilityLabel={PLAN_FORM.percent}
            testID={`${testID}-value`}
          />
        </FormField>
      ) : (
        <>
          <AmountField
            label={PLAN_FORM.newAmount}
            hint={line?.joint ? PLAN_FORM.wholeAmount : undefined}
            field="value"
            value={draft.value}
            form={form}
            onChange={(value) => onChange({ ...draft, value })}
          />
          {line?.oneOff ? null : (
            <Frequency
              value={draft.frequency}
              form={form}
              onChange={(frequency) => onChange({ ...draft, frequency })}
            />
          )}
        </>
      )}
      <Months draft={draft} form={form} />
    </>
  );
}

function AddLine({ draft, form }: PartProps<"addLine">) {
  const { categories, testID, onChange } = form;
  const spending = categories.filter((category) => category !== INCOME);
  const shown = spending.includes(draft.category) ? spending : [...spending, draft.category];
  return (
    <>
      <NameField
        label={PLAN_FORM.lineName}
        value={draft.name}
        form={form}
        onChange={(name) => onChange({ ...draft, name })}
      />
      <Choice
        label={PLAN_FORM.whatChanges}
        variant="segmented"
        options={[
          { value: "out", label: PLAN_FORM.moneyOut },
          { value: "in", label: PLAN_FORM.moneyIn },
        ]}
        value={draft.isIncome ? "in" : "out"}
        onChange={(way) => {
          const isIncome = way === "in";
          const category = isIncome ? INCOME : (spending[0] ?? "expenses");
          onChange({ ...draft, isIncome, category, isEssential: defaultEssential(category) });
        }}
        testID={`${testID}-direction`}
      />
      {draft.isIncome ? null : (
        <>
          <FormField label={PLAN_FORM.category}>
            <SelectField
              label={PLAN_FORM.category}
              options={shown.map((value) => ({ value, label: categoryLabel(value) }))}
              value={draft.category}
              onChange={(category) =>
                onChange({ ...draft, category, isEssential: defaultEssential(category) })
              }
              testID={`${testID}-category`}
            />
          </FormField>
          <Switch
            label={PLAN_FORM.essential}
            hint={EDITOR.essentialHint}
            value={draft.isEssential}
            onValueChange={(isEssential) => onChange({ ...draft, isEssential })}
            testID={`${testID}-essential`}
          />
        </>
      )}
      <AmountField
        label={PLAN_FORM.amount}
        field="amount"
        value={draft.amount}
        form={form}
        onChange={(amount) => onChange({ ...draft, amount })}
      />
      <Choice
        label={PLAN_FORM.frequency}
        options={[{ value: "once", label: PLAN_FORM.once }, ...FREQUENCY_OPTIONS]}
        value={draft.frequency}
        onChange={(frequency) =>
          onChange({ ...draft, frequency, to: frequency === "once" ? null : draft.to })
        }
        testID={`${testID}-frequency`}
      />
      <Months draft={draft} form={form} once={draft.frequency === "once"} />
    </>
  );
}

function ChangeLine({ draft, form }: PartProps<"changeLine">) {
  const { lines, onChange } = form;
  const line = lines.all.find(({ key }) => key === keyOf(draft));
  return (
    <>
      <LineField
        choices={lines.all}
        draft={draft}
        form={form}
        onPick={(picked) =>
          onChange({ ...draft, line: picked, frequency: picked?.frequency ?? draft.frequency })
        }
      />
      <AmountField
        label={PLAN_FORM.newAmount}
        hint={line?.joint ? PLAN_FORM.wholeAmount : undefined}
        field="amount"
        value={draft.amount}
        form={form}
        onChange={(amount) => onChange({ ...draft, amount })}
      />
      {line?.oneOff ? null : (
        <Frequency
          value={draft.frequency}
          form={form}
          onChange={(frequency) => onChange({ ...draft, frequency })}
        />
      )}
      <Months draft={draft} form={form} />
    </>
  );
}

function StopLine({ draft, form }: PartProps<"stopLine">) {
  return (
    <>
      <LineField
        choices={form.lines.all}
        draft={draft}
        form={form}
        onPick={(line) => form.onChange({ ...draft, line })}
      />
      <Months draft={draft} form={form} />
    </>
  );
}

type LineDraft = Extract<DatedDraft, { line: unknown }>;
type PickedChoice = Pick<PlanLineChoice, "ref" | "name"> & Partial<PlanLineChoice>;

const keyOf = ({ line }: LineDraft): string => (line ? planLineKey(line.ref) : "");

function pickedLine(choices: ReadonlyArray<PlanLineChoice>, key: string) {
  const choice = choices.find((one) => one.key === key);
  return choice ? { ref: choice.ref, name: choice.name } : null;
}

function withPicked(choices: ReadonlyArray<PlanLineChoice>, line: LineDraft["line"]) {
  const options = choices.map(({ key, name }) => ({ key, name }));
  const key = line && planLineKey(line.ref);
  return line && key && !options.some((option) => option.key === key)
    ? [{ key, name: line.name }, ...options]
    : options;
}

function NoIncome({ testID }: { testID: string }) {
  return (
    <InlineAlert
      tone="info"
      haptic={false}
      message={PLAN_FORM.noIncomeLines}
      testID={`${testID}-no-income`}
    />
  );
}

function LineField({
  choices,
  draft,
  form,
  onPick,
}: {
  choices: ReadonlyArray<PlanLineChoice>;
  draft: LineDraft;
  form: Form;
  onPick: (line: PickedChoice | null) => void;
}) {
  return (
    <FormField label={PLAN_FORM.line} error={form.errorOf("line")}>
      <SelectField
        label={PLAN_FORM.line}
        options={[
          { value: "", label: PLAN_FORM_PROBLEM.line },
          ...withPicked(choices, draft.line).map(({ key, name }) => ({ value: key, label: name })),
        ]}
        value={keyOf(draft)}
        onChange={(key) => onPick(choices.find((choice) => choice.key === key) ?? null)}
        testID={`${form.testID}-line`}
      />
    </FormField>
  );
}

function NameField({
  label,
  value,
  form,
  onChange,
}: {
  label: string;
  value: string;
  form: Form;
  onChange: (value: string) => void;
}) {
  return (
    <FormField label={label} error={form.errorOf("name")}>
      <TextField
        value={value}
        onChangeText={onChange}
        accessibilityLabel={label}
        autoComplete="off"
        maxLength={MAX_BUDGET_NAME_LENGTH}
        testID={`${form.testID}-name`}
      />
    </FormField>
  );
}

function AmountField({
  label,
  hint,
  field,
  value,
  form,
  onChange,
}: {
  label: string;
  hint?: string;
  field: AmountField;
  value: number | null;
  form: Form;
  onChange: (value: number | null) => void;
}) {
  return (
    <FormField label={label} hint={hint} error={form.errorOf(field)}>
      <CurrencyInput
        value={value}
        onValueChange={(next, text) => {
          form.onTyped(field, budgetAmountProblem(next, text));
          onChange(next);
        }}
        accessibilityLabel={label}
        testID={`${form.testID}-${field}`}
      />
    </FormField>
  );
}

function Frequency({
  value,
  form,
  onChange,
}: {
  value: PlanFrequency;
  form: Form;
  onChange: (value: PlanFrequency) => void;
}) {
  return (
    <Choice
      label={PLAN_FORM.frequency}
      options={FREQUENCY_OPTIONS}
      value={value}
      onChange={onChange}
      testID={`${form.testID}-frequency`}
    />
  );
}

function Choice<T extends string>({
  label,
  options,
  value,
  error = null,
  variant,
  onChange,
  testID,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T | null;
  error?: string | null;
  variant?: "segmented";
  onChange: (value: T) => void;
  testID: string;
}) {
  return (
    <FormField label={label} error={error}>
      <OptionList
        label={label}
        labelHidden
        variant={variant}
        options={options}
        value={value}
        onChange={onChange}
        testID={testID}
      />
    </FormField>
  );
}

function MonthField({
  label,
  field,
  value,
  emptyLabel = DATES.chooseMonth,
  form,
  onChange,
}: {
  label: string;
  field: "from" | "to";
  value: string | null;
  emptyLabel?: string;
  form: Form;
  onChange: (value: string | null) => void;
}) {
  return (
    <BudgetMonthField
      label={label}
      error={form.errorOf(field)}
      value={value}
      today={form.thisMonth}
      emptyLabel={emptyLabel}
      onChange={onChange}
      testID={`${form.testID}-${field}`}
    />
  );
}

function Months({
  draft,
  form,
  once = false,
}: {
  draft: DatedDraft;
  form: Form;
  once?: boolean;
}): ReactNode {
  return (
    <>
      <MonthField
        label={PLAN_FORM.from}
        field="from"
        value={draft.from}
        form={form}
        onChange={(from) => form.onChange({ ...draft, from })}
      />
      {once ? null : (
        <MonthField
          label={PLAN_FORM.until}
          field="to"
          value={draft.to}
          emptyLabel={PLAN_FORM.forGood}
          form={form}
          onChange={(to) => form.onChange({ ...draft, to })}
        />
      )}
    </>
  );
}
