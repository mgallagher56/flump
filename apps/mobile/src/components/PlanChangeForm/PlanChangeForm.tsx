import { FIX_FIELDS } from "@flump/copy/accountForms";
import { categoryLabel, DATES, EDITOR, FREQUENCY_OPTIONS } from "@flump/copy/budget";
import { PLAN_FORM } from "@flump/copy/planAChange";
import { PLAN_FORM_PROBLEM, PLAN_MOVE_HOME, planFullWords } from "@flump/copy/planAChangeForms";
import { planFormWords, THINGS_TO_TRY } from "@flump/copy/thingsToTry";
import { MAX_BUDGET_NAME_LENGTH } from "@flump/finance-engine/budget-dates";
import {
  asksTryAmount,
  bigCostTotal,
  hasSelfEmployedRates,
  needsTryEnd,
  planFormProblems,
  withPayLine,
} from "@flump/finance-engine/plans";
import type {
  NextYearTotals,
  PayPage,
  PlanChange,
  PlanDraftField,
  PlanFrequency,
  PlanSides,
  PlanStarterDraft,
  TryDraft,
} from "@flump/finance-engine/plans";
import { useCallback, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { defaultEssential } from "../../features/budget/budgetModel";
import { planLineKey } from "../../features/budget/plans/planDrafts";
import type { PlanLineChoice, PlanLineChoices } from "../../features/budget/plans/planDrafts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetMonthField } from "../BudgetMonthField/BudgetMonthField";
import { Button } from "../Button/Button";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { PercentInput } from "../PercentInput/PercentInput";
import { PlanChoice } from "../PlanChoice/PlanChoice";
import { PlanHaveChild } from "../PlanHaveChild/PlanHaveChild";
import { PlanLineChoices as PlanLines } from "../PlanLineChoices/PlanLineChoices";
import { PlanMoneyField } from "../PlanMoneyField/PlanMoneyField";
import type { PlanFieldForm, PlanMoneyName } from "../PlanMoneyField/PlanMoneyField";
import { PlanMoveHome } from "../PlanMoveHome/PlanMoveHome";
import { PlanNewPay } from "../PlanNewPay/PlanNewPay";
import { PlanNextYear } from "../PlanNextYear/PlanNextYear";
import { PlanSelfEmployed } from "../PlanSelfEmployed/PlanSelfEmployed";
import { PlanTryResult } from "../PlanTryResult/PlanTryResult";
import { SelectField } from "../SelectField/SelectField";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { createStyles } from "./PlanChangeForm.styles";

export interface PlanChangeFormProps {
  draft: PlanStarterDraft;
  onChange: (draft: PlanStarterDraft) => void;
  lines: PlanLineChoices;
  categories: ReadonlyArray<string>;
  thisMonth: string;
  pay: PayPage;
  hasNotice?: boolean;
  tryWords?: ReadonlyArray<string>;
  nextYear?: PlanSides<NextYearTotals> | null;
  onOpenRetirement?: () => void;
  onOpenChildcare?: () => void;
  editing?: PlanChange | null;
  noRoom?: boolean;
  onSubmit: () => void;
  onInvalid?: () => void;
  onCancel: () => void;
  testID?: string;
}

interface PartProps<S extends PlanStarterDraft["starter"]> {
  draft: Extract<PlanStarterDraft, { starter: S }>;
  form: Form;
}

interface Form
  extends
    PlanFieldForm,
    Pick<
      PlanChangeFormProps,
      | "onChange"
      | "lines"
      | "categories"
      | "thisMonth"
      | "pay"
      | "onOpenRetirement"
      | "onOpenChildcare"
    > {
  hasNotice: boolean;
  tryWords: ReadonlyArray<string>;
  nextYear: PlanSides<NextYearTotals> | null;
}

type DatedDraft = Exclude<
  PlanStarterDraft,
  { starter: "bigCost" | "selfEmployed" | "moveHome" | "haveChild" | "tryOne" | "nextYear" }
>;

const INCOME = "income";

export function PlanChangeForm({
  draft,
  onChange,
  lines,
  categories,
  thisMonth,
  pay,
  hasNotice = false,
  tryWords = [],
  nextYear = null,
  onOpenRetirement,
  onOpenChildcare,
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
  const [unread, setUnread] = useState<Readonly<Partial<Record<PlanDraftField, string>>>>({});
  const problems = planFormProblems(draft, { thisMonth, editing });
  const onTyped = useCallback(
    (field: PlanMoneyName, problem: string | null) =>
      setUnread((was) => ({ ...was, [field]: problem ?? undefined })),
    [],
  );
  const wrong = problems.length > 0 || Object.values(unread).some(Boolean);
  const form: Form = {
    onChange,
    lines,
    categories,
    thisMonth,
    pay,
    hasNotice,
    tryWords,
    nextYear,
    onOpenRetirement,
    onOpenChildcare,
    errorOf: (field) =>
      tried
        ? (unread[field] ?? (problems.includes(field) ? PLAN_FORM_PROBLEM[field] : null))
        : null,
    onTyped,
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
        {planFormWords(draft).name}
      </Text>
      {tried && wrong ? (
        <InlineAlert haptic={false} message={FIX_FIELDS} testID={`${testID}-fix`} />
      ) : null}
      <Questions draft={draft} form={form} />
      {noRoom ? (
        <InlineAlert tone="info" message={planFullWords(draft.starter)} testID={`${testID}-full`} />
      ) : null}
      <View style={styles.actions}>
        {(draft.starter === "tryOne" && hasNothingToTry(draft, lines)) ||
        (draft.starter === "selfEmployed" && !hasSelfEmployedRates(draft)) ? null : (
          <Button
            label={editing ? PLAN_FORM.update : PLAN_FORM.add}
            testID={`${testID}-submit`}
            onPress={submit}
          />
        )}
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
    case "newPay":
      return <NewPay draft={draft} form={form} />;
    case "selfEmployed":
      return <SelfEmployed draft={draft} form={form} />;
    case "moveHome":
      return <MoveHome draft={draft} form={form} />;
    case "haveChild":
      return <HaveChild draft={draft} form={form} />;
    case "tryOne":
      return <TryOne draft={draft} form={form} />;
    case "nextYear":
      return (
        <PlanNextYear
          draft={draft}
          totals={form.nextYear}
          hasChanges={form.hasNotice}
          form={form}
          onDraft={form.onChange}
        />
      );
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
  const { testID, errorOf, onChange } = form;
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
      <PlanChoice
        label={PLAN_FORM.way}
        options={[
          { value: "once", label: PLAN_FORM.wayOnce },
          { value: "monthly", label: PLAN_FORM.wayMonthly },
        ]}
        value={draft.way}
        error={errorOf("way")}
        onChange={(way) => onChange({ ...draft, way, amount: null, monthly: null, payments: null })}
        testID={`${testID}-way`}
      />
      {draft.way === null ? null : (
        <PlanMoneyField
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
          <PlanMoneyField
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
  const { lines, onChange } = form;
  return (
    <>
      <PayLine draft={draft} form={form} onPick={(line) => onChange({ ...draft, line })} />
      <PlanMoneyField
        label={PLAN_FORM.lowerPayAmount}
        hint={isJoint(lines, draft.line) ? PLAN_FORM.jointPayHint : PLAN_FORM.lowerPayHint}
        field="amount"
        value={draft.amount}
        form={form}
        onChange={(amount) => onChange({ ...draft, amount })}
      />
      <Months draft={draft} form={form} />
    </>
  );
}

function NewPay({ draft, form }: PartProps<"newPay">) {
  const { lines, pay, hasNotice, onChange, onOpenRetirement } = form;
  return (
    <>
      <PayLine
        draft={draft}
        form={form}
        onPick={(line) => onChange(withPayLine(pay, draft, line, isJoint(lines, line)))}
      />
      <PlanNewPay
        draft={draft}
        pay={pay}
        form={form}
        hasNotice={hasNotice}
        onDraft={onChange}
        onOpenRetirement={onOpenRetirement}
      />
      <Months draft={draft} form={form} />
    </>
  );
}

function SelfEmployed({ draft, form }: PartProps<"selfEmployed">) {
  const { lines, thisMonth, hasNotice, onChange } = form;
  return (
    <PlanSelfEmployed
      draft={draft}
      offered={lines.income.filter(({ oneOff }) => !oneOff)}
      thisMonth={thisMonth}
      form={form}
      hasNotice={hasNotice}
      onDraft={onChange}
    />
  );
}

function MoveHome({ draft, form }: PartProps<"moveHome">) {
  const { lines, hasNotice, onChange } = form;
  return (
    <>
      <MonthField
        label={PLAN_MOVE_HOME.month}
        field="from"
        value={draft.month}
        form={form}
        onChange={(month) => onChange({ ...draft, month })}
      />
      <PlanMoveHome
        draft={draft}
        offered={lines.home}
        form={form}
        hasNotice={hasNotice}
        onDraft={onChange}
      />
    </>
  );
}

function HaveChild({ draft, form }: PartProps<"haveChild">) {
  const { lines, pay, thisMonth, hasNotice, onChange, onOpenChildcare } = form;
  return (
    <PlanHaveChild
      draft={draft}
      offered={lines.income.filter(({ oneOff }) => !oneOff)}
      pay={pay}
      thisMonth={thisMonth}
      form={form}
      hasNotice={hasNotice}
      onDraft={onChange}
      onOpenChildcare={onOpenChildcare}
    />
  );
}

const TRY_AMOUNT = {
  newAmount: PLAN_FORM.newAmount,
  setAside: THINGS_TO_TRY.setAside,
  extraMoney: THINGS_TO_TRY.extra,
  pause: "",
  moveOneOff: "",
} as const;

const linesToTry = ({ option }: TryDraft, { tries }: PlanLineChoices) => tries[option] ?? [];
const hasNothingToTry = (draft: TryDraft, lines: PlanLineChoices): boolean =>
  draft.option !== "extraMoney" && linesToTry(draft, lines).length === 0;

function TryOne({ draft, form }: PartProps<"tryOne">) {
  const { lines, tryWords, testID, onChange } = form;
  const { option } = draft;
  const offered = linesToTry(draft, lines);
  if (hasNothingToTry(draft, lines)) {
    return (
      <Text color="secondary" testID={`${testID}-no-line`}>
        {THINGS_TO_TRY.noLine}
      </Text>
    );
  }
  const moves = option === "moveOneOff";
  return (
    <>
      {option === "extraMoney" ? null : (
        <LineField
          label={option === "setAside" ? THINGS_TO_TRY.savingsLine : THINGS_TO_TRY.cost}
          choices={offered}
          draft={draft}
          form={form}
          onPick={(line) =>
            onChange({
              ...draft,
              line,
              frequency:
                option === "newAmount" ? (line?.frequency ?? draft.frequency) : draft.frequency,
            })
          }
        />
      )}
      {asksTryAmount(option) ? (
        <PlanMoneyField
          label={TRY_AMOUNT[option]}
          hint={isJoint(lines, draft.line) ? PLAN_FORM.wholeAmount : undefined}
          field="amount"
          value={draft.amount}
          form={form}
          onChange={(amount) => onChange({ ...draft, amount })}
        />
      ) : null}
      {option === "newAmount" ? (
        <Frequency
          value={draft.frequency}
          form={form}
          onChange={(frequency) => onChange({ ...draft, frequency })}
        />
      ) : null}
      <MonthField
        label={moves ? THINGS_TO_TRY.newMonth : PLAN_FORM.from}
        field="from"
        value={draft.from}
        form={form}
        onChange={(from) => onChange({ ...draft, from })}
      />
      {moves ? null : (
        <MonthField
          label={PLAN_FORM.until}
          field="to"
          value={draft.to}
          emptyLabel={needsTryEnd(option) ? undefined : PLAN_FORM.forGood}
          form={form}
          onChange={(to) => onChange({ ...draft, to })}
        />
      )}
      <PlanTryResult words={tryWords} />
    </>
  );
}

function IncomeStopped({ draft, form }: PartProps<"incomeStopped">) {
  const { lines, testID, errorOf, onChange } = form;
  return (
    <>
      {lines.income.length === 0 ? <NoIncome testID={testID} /> : null}
      <PlanLines
        label={PLAN_FORM.incomeLines}
        offered={lines.income}
        picked={draft.lines}
        error={errorOf("line")}
        onPick={(picked) => onChange({ ...draft, lines: picked })}
        testID={`${testID}-line`}
      />
      <PlanMoneyField
        optional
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
  const { lines, testID, errorOf, onChange } = form;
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
      <PlanChoice
        label={PLAN_FORM.by}
        variant="segmented"
        options={[
          { value: "amount", label: PLAN_FORM.byAmount },
          { value: "percent", label: PLAN_FORM.byPercent },
        ]}
        value={draft.by}
        onChange={(by) => onChange({ ...draft, by, value: null })}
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
          <PlanMoneyField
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
      <PlanChoice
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
      <PlanMoneyField
        label={PLAN_FORM.amount}
        field="amount"
        value={draft.amount}
        form={form}
        onChange={(amount) => onChange({ ...draft, amount })}
      />
      <PlanChoice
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
      <PlanMoneyField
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

type LineDraft = Extract<DatedDraft, { line: unknown }> | TryDraft;
type PickedChoice = Pick<PlanLineChoice, "ref" | "name"> & Partial<PlanLineChoice>;

const keyOf = ({ line }: LineDraft): string => (line ? planLineKey(line.ref) : "");

const isJoint = ({ all }: PlanLineChoices, line: LineDraft["line"]): boolean =>
  line !== null && all.some(({ key, joint }) => joint && key === planLineKey(line.ref));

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

function PayLine({
  draft,
  form: { lines, testID, errorOf },
  onPick,
}: {
  draft: Extract<LineDraft, { starter: "lowerPay" | "newPay" }>;
  form: Form;
  onPick: (line: LineDraft["line"]) => void;
}) {
  const pay = lines.income.filter(({ oneOff }) => !oneOff);
  return (
    <>
      {pay.length === 0 ? <NoIncome testID={testID} /> : null}
      <PlanChoice
        label={PLAN_FORM.payLine}
        options={withPicked(pay, draft.line).map(({ key, name }) => ({ value: key, label: name }))}
        value={draft.line && planLineKey(draft.line.ref)}
        error={errorOf("line")}
        onChange={(key) => onPick(pickedLine(pay, key))}
        testID={`${testID}-line`}
      />
    </>
  );
}

function LineField({
  label = PLAN_FORM.line,
  choices,
  draft,
  form,
  onPick,
}: {
  label?: string;
  choices: ReadonlyArray<PlanLineChoice>;
  draft: LineDraft;
  form: Form;
  onPick: (line: PickedChoice | null) => void;
}) {
  return (
    <FormField label={label} error={form.errorOf("line")}>
      <SelectField
        label={label}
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
    <PlanChoice
      label={PLAN_FORM.frequency}
      options={FREQUENCY_OPTIONS}
      value={value}
      onChange={onChange}
      testID={`${form.testID}-frequency`}
    />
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
