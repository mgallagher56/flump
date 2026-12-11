import type { UpdateProfileRequest } from "@flump/api-contract";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import {
  EMPLOYMENT_TYPE_OPTIONS,
  formatPlans,
  PAY_DETAILS,
  STUDENT_LOAN_NOT_SET,
  STUDENT_LOAN_OPTIONS,
  TAX_REGION_OPTIONS,
} from "../../copy/pay";
import { amountProblem, amountProblemMessage } from "../../features/accounts/accountFormModel";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput } from "../PercentInput/PercentInput";
import { Text } from "../Text/Text";
import { createStyles } from "./PayDetailsForm.styles";

type EmploymentType = (typeof EMPLOYMENT_TYPE_OPTIONS)[number]["value"];
type TaxRegion = (typeof TAX_REGION_OPTIONS)[number]["value"];
type Plan = NonNullable<UpdateProfileRequest["studentLoanPlans"]>[number];
type Method = "" | "sacrifice" | "noSacrifice";

/** The saved pay facts the sheet starts from. Unanswered stays null, never a stand-in. */
export interface PayDetailsValues {
  annualSalary: number | null;
  employmentType: EmploymentType;
  taxRegion: TaxRegion;
  /** Null is not answered ("no loan assumed"); empty is "None". */
  studentLoanPlans: ReadonlyArray<Plan> | null;
  pensionPercent: number | null;
  isSalarySacrifice: boolean | null;
}

/** What a save sends: only the fields the person changed, as the contract's PATCH body has them. */
export type PayDetailsUpdate = Pick<
  UpdateProfileRequest,
  | "annualSalary"
  | "employmentType"
  | "taxRegion"
  | "studentLoanPlans"
  | "pensionPercent"
  | "isSalarySacrifice"
  | "isSalarySacrificeEmployerNi"
>;

/** A link to where the rest of the profile is changed (the website for now, S12). */
interface ElsewhereLink {
  label: string;
  /** The button's accessible name, when its words do not say where it goes. */
  accessibilityLabel?: string;
  onPress: () => void;
  /** Cannot be pressed just now (a link that closes the sheet, while a save runs). */
  disabled?: boolean;
  testID?: string;
}

export interface PayDetailsFormProps {
  initial: PayDetailsValues;
  /** A save is running: Save says so and ignores presses. */
  saving?: boolean;
  /** What went wrong with the last save, in web's words. */
  error?: string | null;
  /** The connection dropped: what was typed stays, Save is off and one line says why. */
  offline?: boolean;
  /**
   * Offline, but the change is kept on the phone and sent on reconnect (11 December 2026): Save
   * works, and one line says so.
   */
  savesLater?: boolean;
  /** Called with the changed fields only; never called when nothing changed or a field is wrong. */
  onSave: (update: PayDetailsUpdate) => void;
  onCancel: () => void;
  /** Year of birth and the other pension fields, on the website. */
  elsewhere?: ReadonlyArray<ElsewhereLink>;
  /** Defaults to "pay-details". */
  testID?: string;
}

/** The contract's plans, so a chosen option is read back as one with no cast. */
const PLANS: ReadonlyArray<Plan> = ["PLAN_1", "PLAN_2", "PLAN_4", "PLAN_5", "POSTGRAD"];
const MULTIPLE = "MULTIPLE";
const NONE = "NONE";

/** Web's student loan select value for the saved plans. */
function planChoice(plans: ReadonlyArray<Plan> | null): string {
  if (plans === null) {
    return "";
  }
  if (plans.length > 1) {
    return MULTIPLE;
  }
  return plans[0] ?? NONE;
}

const methodChoice = (value: boolean | null): Method =>
  value === null ? "" : value ? "sacrifice" : "noSacrifice";

/**
 * The pay details sheet (E12 S13, plan 9.10d decision 3): the six facts web's take-home needs,
 * with web's labels and options: the salary and employment type (`AgeAndPaySection`), where tax is
 * paid and the student loan plan (`ProfileTab`), the employee pension contribution and its method
 * (`PensionDetails`). Save sends only what changed; a blank pension rate that was saved keeps its
 * saved value, as web's. It saves nothing itself: the screen sends the change and passes back what
 * went wrong. Year of birth and the other pension fields open the website.
 */
export function PayDetailsForm({
  initial,
  saving = false,
  error = null,
  offline = false,
  savesLater = false,
  onSave,
  onCancel,
  elsewhere = [],
  testID = "pay-details",
}: PayDetailsFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [salary, setSalary] = useState(initial.annualSalary);
  const [salaryText, setSalaryText] = useState(() =>
    initial.annualSalary === null ? "" : String(initial.annualSalary),
  );
  const [employment, setEmployment] = useState<EmploymentType>(initial.employmentType);
  const [region, setRegion] = useState<TaxRegion>(initial.taxRegion);
  const [plan, setPlan] = useState(() => planChoice(initial.studentLoanPlans));
  const [pension, setPension] = useState(initial.pensionPercent);
  const [pensionText, setPensionText] = useState(() =>
    initial.pensionPercent === null ? "" : String(initial.pensionPercent),
  );
  const [method, setMethod] = useState<Method>(() => methodChoice(initial.isSalarySacrifice));
  // The fields the person changed: only these are sent, so nothing else is overwritten.
  const [changed, setChanged] = useState<ReadonlySet<keyof PayDetailsUpdate>>(new Set());
  const [tried, setTried] = useState(false);
  const touch = (key: keyof PayDetailsUpdate) => setChanged((was) => new Set(was).add(key));

  const salaryProblem = amountProblem(salary, salaryText);
  const salaryError = tried && salaryProblem ? amountProblemMessage(salaryProblem, false) : null;
  // PercentInput reads 0 to any size; the contract's bounds are 0 to 100.
  const pensionBad =
    (pension === null && pensionText.trim() !== "") || (pension !== null && pension > 100);
  const pensionError = tried && pensionBad ? PAY_DETAILS.pensionProblem : null;

  const planOptions = [
    { value: "", label: STUDENT_LOAN_NOT_SET },
    ...((initial.studentLoanPlans?.length ?? 0) > 1
      ? [{ value: MULTIPLE, label: formatPlans(initial.studentLoanPlans ?? []) }]
      : []),
    ...STUDENT_LOAN_OPTIONS,
  ];
  const methodOptions: ReadonlyArray<{ value: Method; label: string }> = [
    { value: "", label: PAY_DETAILS.notSet },
    { value: "sacrifice", label: PAY_DETAILS.methodSacrifice },
    { value: "noSacrifice", label: PAY_DETAILS.methodNoSacrifice },
  ];

  const submit = () => {
    if (offline) {
      return;
    }
    setTried(true);
    if (salaryProblem || pensionBad) {
      return;
    }
    const update: PayDetailsUpdate = {};
    if (changed.has("annualSalary")) {
      update.annualSalary = salary;
    }
    if (changed.has("employmentType")) {
      update.employmentType = employment === "" ? null : employment;
    }
    if (changed.has("taxRegion")) {
      update.taxRegion = region === "" ? null : region;
    }
    // Several saved plans are kept as they are unless one is picked (web's rule).
    if (changed.has("studentLoanPlans") && plan !== MULTIPLE) {
      const picked = PLANS.find((p) => p === plan);
      update.studentLoanPlans = plan === "" ? null : picked ? [picked] : [];
    }
    // A saved rate emptied is not cleared by accident: it keeps its saved value (web's rule).
    if (changed.has("pensionPercent") && (pension !== null || initial.pensionPercent === null)) {
      update.pensionPercent = pension;
    }
    if (changed.has("isSalarySacrifice")) {
      update.isSalarySacrifice = method === "" ? null : method === "sacrifice";
      // As web's pension form: with no salary sacrifice the employer adds no National Insurance.
      if (method !== "sacrifice") {
        update.isSalarySacrificeEmployerNi = false;
      }
    }
    if (Object.keys(update).length === 0) {
      onCancel();
      return;
    }
    onSave(update);
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {PAY_DETAILS.title}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : savesLater ? (
        <InlineAlert tone="info" message={OFFLINE_EDITS.formNote} testID={`${testID}-later`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      <FormField label={PAY_DETAILS.salary} error={salaryError}>
        <CurrencyInput
          value={salary}
          onValueChange={(value, text) => {
            setSalary(value);
            setSalaryText(text);
            touch("annualSalary");
          }}
          accessibilityLabel={PAY_DETAILS.salary}
          testID={`${testID}-salary`}
        />
      </FormField>
      <OptionList
        label={PAY_DETAILS.employmentType}
        options={EMPLOYMENT_TYPE_OPTIONS}
        value={employment}
        onChange={(value) => {
          setEmployment(value);
          touch("employmentType");
        }}
        testID={`${testID}-employment`}
      />
      <OptionList
        label={PAY_DETAILS.taxRegion}
        options={TAX_REGION_OPTIONS}
        value={region}
        onChange={(value) => {
          setRegion(value);
          touch("taxRegion");
        }}
        testID={`${testID}-region`}
      />
      <OptionList
        label={PAY_DETAILS.studentLoan}
        options={planOptions}
        value={plan}
        onChange={(value) => {
          setPlan(value);
          touch("studentLoanPlans");
        }}
        testID={`${testID}-student-loan`}
      />
      <FormField label={PAY_DETAILS.pension} error={pensionError}>
        <PercentInput
          value={pension}
          // The contract's PensionPercent keeps up to 4 decimal places.
          decimals={4}
          onValueChange={(value, text) => {
            setPension(value);
            setPensionText(text);
            touch("pensionPercent");
          }}
          accessibilityLabel={PAY_DETAILS.pension}
          testID={`${testID}-pension`}
        />
      </FormField>
      <OptionList
        label={PAY_DETAILS.method}
        hint={PAY_DETAILS.methodHint}
        options={methodOptions}
        value={method}
        onChange={(value) => {
          setMethod(value);
          touch("isSalarySacrifice");
        }}
        testID={`${testID}-method`}
      />
      {elsewhere.length > 0 ? (
        <View style={styles.elsewhere}>
          <Text textStyle="body.sm" color="secondary">
            {PAY_DETAILS.elsewhere}
          </Text>
          {elsewhere.map((link) => (
            <Button
              key={link.label}
              label={link.label}
              accessibilityLabel={link.accessibilityLabel}
              variant="link"
              size="sm"
              accessibilityRole="link"
              testID={link.testID}
              disabled={link.disabled}
              onPress={link.onPress}
            />
          ))}
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button
          label={PAY_DETAILS.save}
          pending={saving}
          disabled={offline}
          testID={`${testID}-save`}
          onPress={submit}
        />
        <Button
          label={PAY_DETAILS.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
