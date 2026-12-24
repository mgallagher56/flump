import type { UpdateProfileRequest } from "@flump/api-contract";
import {
  CONTRIBUTION_UNIT_LABEL,
  contributionUnitItems,
  EMPLOYMENT_TYPE_OPTIONS,
  formatPlans,
  hourlyPayHint,
  noSalaryForMonthly,
  payDayAmountHint,
  payDayAmountLabel,
  PAY_DETAILS,
  PAY_ENTRY_OPTIONS,
  PAY_FREQUENCY_OPTIONS,
  salaryPerPayDay,
  STUDENT_LOAN_NOT_SET,
  STUDENT_LOAN_OPTIONS,
  TAX_REGION_OPTIONS,
  yourPensionContributionLabel,
} from "@flump/copy/pay";
import type { ContributionUnit, PayEntry } from "@flump/copy/pay";
import { PAID_FROM, PAY_HISTORY_FORM, PAY_MONTH_PROBLEMS } from "@flump/copy/payHistory";
import { NOT_SET, pounds } from "@flump/copy/pension";
import {
  amountPerPayDay,
  annualFromPayDay,
  apiPayFrequency,
  annualPayFromHourlyRate,
  contributionMonthlyFromPercent,
  contributionMonthlyHint,
  contributionPercentFromMonthly,
  contributionPercentHint,
  heldPay,
  MAX_HOURLY_RATE,
  MAX_HOURS_A_WEEK,
  MAX_PAY_DAY_AMOUNT,
  pastMonthYears,
  PAY_DAYS_A_YEAR,
  payMonthProblem,
  pickPastMonth,
  salaryFromHourlyAnswers,
  samePay,
} from "@flump/finance-engine/pay";
import type { PayBasis, PayFrequency, SavedPayChange } from "@flump/finance-engine/pay";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { amountProblem, amountProblemMessage } from "../../features/accounts/accountFormModel";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { MonthYearField } from "../MonthYearField/MonthYearField";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput } from "../PercentInput/PercentInput";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { createStyles } from "./PayDetailsForm.styles";

type EmploymentType = (typeof EMPLOYMENT_TYPE_OPTIONS)[number]["value"];
type TaxRegion = (typeof TAX_REGION_OPTIONS)[number]["value"];
type Plan = NonNullable<UpdateProfileRequest["studentLoanPlans"]>[number];
type Method = "" | "sacrifice" | "noSacrifice";

/** The saved pay facts the sheet starts from. Unanswered stays null, never a stand-in. */
export interface PayDetailsValues {
  annualSalary: number | null;
  /** The take-home typed; asked only outside the UK, where none is worked out. */
  monthlyTakeHome?: number | null;
  payFrequency: PayFrequency;
  payBasis: PayBasis;
  hourlyRate: number | null;
  usualHoursAWeek: number | null;
  /** The hours log average (Pay page); hourly pay uses it over the usual hours. */
  loggedHoursAWeek?: number | null;
  /** Pay before tax for one pay day, when pay was typed that way; it sets the salary. */
  payDayAmount?: number | null;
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
  | "monthlyTakeHome"
  | "payFrequency"
  | "paidTwiceAMonth"
  | "payBasis"
  | "hourlyRate"
  | "usualHoursAWeek"
  | "payDayAmount"
  | "employmentType"
  | "taxRegion"
  | "studentLoanPlans"
  | "pensionPercent"
  | "isSalarySacrifice"
  | "isSalarySacrificeEmployerNi"
  | "payPaidFrom"
  | "payCorrection"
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
  /** "YYYY-MM": when new pay began, unless the person says. */
  thisMonth: string;
  /** The pay history as last read, to check that month against. */
  payHistory?: ReadonlyArray<Pick<SavedPayChange, "id" | "startMonth" | "current">>;
  /**
   * False outside the UK: the sheet asks for the take-home pay and employment type only. The UK
   * answers saved are neither shown nor sent, so they are kept. Defaults to the UK.
   */
  ukRules?: boolean;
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
  /** Where the year of birth and the employer's contribution are changed. */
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
 * went wrong. Year of birth opens Profile and the other pension fields open Your pension.
 */
export function PayDetailsForm({
  initial,
  thisMonth,
  payHistory = [],
  ukRules = true,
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
  const [takeHome, setTakeHome] = useState(initial.monthlyTakeHome ?? null);
  const [takeHomeText, setTakeHomeText] = useState(() =>
    initial.monthlyTakeHome == null ? "" : String(initial.monthlyTakeHome),
  );
  const [frequency, setFrequency] = useState<PayFrequency>(initial.payFrequency);
  const savedAmount = initial.payDayAmount ?? null;
  const [entry, setEntry] = useState<PayEntry>(
    initial.payBasis === "hourly" ? "hourly" : savedAmount !== null ? "pay-day" : "salary",
  );
  const [amount, setAmount] = useState(savedAmount);
  const [amountText, setAmountText] = useState(() =>
    savedAmount === null ? "" : String(savedAmount),
  );
  const [rate, setRate] = useState(initial.hourlyRate);
  const [rateText, setRateText] = useState(() =>
    initial.hourlyRate === null ? "" : String(initial.hourlyRate),
  );
  const [hours, setHours] = useState(initial.usualHoursAWeek);
  const [hoursText, setHoursText] = useState(() =>
    initial.usualHoursAWeek === null ? "" : String(initial.usualHoursAWeek),
  );
  const [employment, setEmployment] = useState<EmploymentType>(initial.employmentType);
  const [region, setRegion] = useState<TaxRegion>(initial.taxRegion);
  const [plan, setPlan] = useState(() => planChoice(initial.studentLoanPlans));
  const [pension, setPension] = useState(initial.pensionPercent);
  const [pensionText, setPensionText] = useState(() =>
    initial.pensionPercent === null ? "" : String(initial.pensionPercent),
  );
  const [unitChoice, setUnitChoice] = useState<ContributionUnit>("percent");
  // Undefined until pounds are typed: the field then shows the pounds the percentage comes to.
  const [typedMonthly, setTypedMonthly] = useState<{ value: number | null; text: string }>();
  const [method, setMethod] = useState<Method>(() => methodChoice(initial.isSalarySacrifice));
  // The fields the person changed: only these are sent, so nothing else is overwritten.
  const [changed, setChanged] = useState<ReadonlySet<keyof PayDetailsUpdate>>(new Set());
  const [paidFrom, setPaidFrom] = useState<string | null>(thisMonth);
  const [mistake, setMistake] = useState(false);
  const [tried, setTried] = useState(false);
  const touch = (key: keyof PayDetailsUpdate) => setChanged((was) => new Set(was).add(key));

  const hourly = ukRules && entry === "hourly";
  const byPayDay = ukRules && entry === "pay-day";
  // With hourly pay or an amount per pay day the salary is worked out, so it is not checked.
  const salaryProblem = hourly || byPayDay || !ukRules ? null : amountProblem(salary, salaryText);
  const takeHomeProblem = ukRules ? null : amountProblem(takeHome, takeHomeText);
  const takeHomeError =
    tried && takeHomeProblem ? amountProblemMessage(takeHomeProblem, false) : null;
  const salaryError = tried && salaryProblem ? amountProblemMessage(salaryProblem, false) : null;
  const amountIssue = byPayDay ? amountProblem(amount, amountText) : null;
  const amountBad = byPayDay && (amount === null || amount > MAX_PAY_DAY_AMOUNT);
  const amountError =
    tried && (amountIssue !== null || amountBad)
      ? amountIssue
        ? amountProblemMessage(amountIssue, false)
        : PAY_DETAILS.payDayProblem
      : null;
  const amountYear = amount === null ? null : annualFromPayDay(amount, frequency);
  const rateProblem = hourly ? amountProblem(rate, rateText) : null;
  const rateBad = rateProblem !== null || (hourly && rate !== null && rate > MAX_HOURLY_RATE);
  const hoursBad =
    hourly &&
    ((hours === null && hoursText.trim() !== "") || (hours !== null && hours > MAX_HOURS_A_WEEK));
  // Hourly pay needs both: the server refuses one without the other.
  const hourlyMissing = hourly && (rate === null || hours === null);
  const rateError =
    tried && rateBad
      ? rateProblem
        ? amountProblemMessage(rateProblem, false)
        : PAY_DETAILS.hourlyProblem
      : null;
  const hoursError = tried && hoursBad ? PAY_DETAILS.hoursProblem : null;
  const hourlyError =
    tried && hourlyMissing && !rateBad && !hoursBad ? PAY_DETAILS.hourlyProblem : null;
  // The server's rule: the hours log average over the usual hours when there is one.
  const logged = initial.loggedHoursAWeek ?? null;
  const yearFor = (r: number, h: number) =>
    salaryFromHourlyAnswers({
      payBasis: "hourly",
      hourlyRate: r,
      usualHoursAWeek: h,
      loggedHoursAWeek: logged,
    }) ?? annualPayFromHourlyRate(r, h);
  const hourlyYear = rate !== null && hours !== null ? yearFor(rate, hours) : null;
  const hoursHint =
    hourlyYear === null
      ? PAY_DETAILS.hourlyPrompt
      : hourlyPayHint(
          hourlyYear,
          amountPerPayDay(hourlyYear, frequency),
          frequency,
          logged !== null,
        );
  const salaryHint =
    frequency !== "monthly" && salary !== null && salary > 0
      ? salaryPerPayDay(amountPerPayDay(salary, frequency), frequency)
      : undefined;
  const paidBefore = heldPay(initial, ukRules);
  const paidAfter = heldPay(
    {
      payBasis: hourly ? "hourly" : "salary",
      hourlyRate: rate,
      annualSalary: byPayDay ? amountYear : salary,
      monthlyTakeHome: ukRules ? initial.monthlyTakeHome : takeHome,
    },
    ukRules,
  );
  const payChanged = paidAfter !== null && !samePay(paidBefore, paidAfter);
  const isMistake = mistake && paidBefore !== null;
  // A second change in a month takes the first one's place, so that month is not taken.
  const monthProblem =
    payChanged && !isMistake
      ? payMonthProblem(paidFrom, {
          rows: payHistory.filter((row) => row.startMonth !== paidFrom),
          id: null,
          current: true,
          thisMonth,
        })
      : null;
  // Pounds a month are worked out from the salary this sheet would save, so a salary changed
  // after them keeps the pounds and moves the percentage.
  const basis = { annualSalary: hourly ? hourlyYear : byPayDay ? amountYear : salary };
  const canUseMonthly = (basis.annualSalary ?? 0) > 0;
  const monthlyUnit = canUseMonthly && unitChoice === "monthly";
  const monthlyFromRate = contributionMonthlyFromPercent(pension, basis);
  const monthlyShown = typedMonthly
    ? typedMonthly.value
    : monthlyFromRate === null
      ? null
      : Math.round(monthlyFromRate * 100) / 100;
  const contribution =
    monthlyUnit && typedMonthly
      ? contributionPercentFromMonthly(typedMonthly.value, basis)
      : pension;
  const monthlyProblem =
    monthlyUnit && typedMonthly ? amountProblem(typedMonthly.value, typedMonthly.text) : null;
  // PercentInput reads 0 to any size; the contract's bounds are 0 to 100.
  const pensionBad =
    monthlyProblem !== null ||
    (!monthlyUnit && pension === null && pensionText.trim() !== "") ||
    (contribution !== null && contribution > 100);
  const pensionError =
    tried && pensionBad
      ? monthlyProblem
        ? amountProblemMessage(monthlyProblem, false)
        : monthlyUnit
          ? PAY_DETAILS.pensionMonthlyProblem
          : PAY_DETAILS.pensionProblem
      : null;
  const pensionHint =
    contribution === null
      ? initial.pensionPercent === null
        ? NOT_SET
        : undefined
      : monthlyUnit
        ? contributionPercentHint(contribution)
        : contributionMonthlyHint(monthlyFromRate, pounds);
  const pensionLabel = yourPensionContributionLabel(monthlyUnit ? "monthly" : "percent");
  const switchUnit = (next: ContributionUnit) => {
    if (typedMonthly) {
      setPension(contribution);
      setPensionText(contribution === null ? "" : String(contribution));
      setTypedMonthly(undefined);
    }
    setUnitChoice(next);
  };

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
    const payBad =
      salaryProblem !== null ||
      amountIssue !== null ||
      amountBad ||
      rateBad ||
      hoursBad ||
      hourlyMissing;
    if (takeHomeProblem || payBad || pensionBad || monthProblem) {
      return;
    }
    const update: PayDetailsUpdate = {};
    if (changed.has("monthlyTakeHome")) {
      update.monthlyTakeHome = takeHome;
    }
    if (changed.has("payFrequency")) {
      Object.assign(update, apiPayFrequency(frequency));
    }
    if (hourly) {
      // Sent together, so the server works the salary out from this rate and these hours.
      const hourlyChanged =
        changed.has("payBasis") || changed.has("hourlyRate") || changed.has("usualHoursAWeek");
      if (hourlyChanged && rate !== null && hours !== null) {
        update.payBasis = "hourly";
        update.hourlyRate = rate;
        update.usualHoursAWeek = hours;
        // The salary the server works out from them, by the same rule, so a save kept on the
        // phone while offline shows the new salary and take-home at once. The server works it out
        // again from the hours log as it stands when the save lands, so a figure gone stale since
        // (hours logged on another device) is replaced, not refused.
        update.annualSalary = yearFor(rate, hours);
        if (savedAmount !== null) {
          update.payDayAmount = null;
        }
      }
    } else if (byPayDay) {
      // The amount goes with the frequency it is for, and the salary they give goes with them, as
      // for hourly pay: a save kept on the phone shows it at once, and the server works it out again.
      const payDayChanged =
        changed.has("payBasis") || changed.has("payDayAmount") || changed.has("payFrequency");
      if (payDayChanged && amount !== null) {
        update.payBasis = "salary";
        Object.assign(update, apiPayFrequency(frequency));
        update.payDayAmount = amount;
        update.annualSalary = annualFromPayDay(amount, frequency);
      }
    } else {
      if (changed.has("payBasis")) {
        update.payBasis = "salary";
        if (savedAmount !== null) {
          update.payDayAmount = null;
        }
      }
      if (changed.has("annualSalary")) {
        update.annualSalary = salary;
      }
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
    if (
      changed.has("pensionPercent") &&
      (contribution !== null || initial.pensionPercent === null)
    ) {
      update.pensionPercent = contribution;
    }
    if (changed.has("isSalarySacrifice")) {
      update.isSalarySacrifice = method === "" ? null : method === "sacrifice";
      // As web's pension form: with no salary sacrifice the employer adds no National Insurance.
      if (method !== "sacrifice") {
        update.isSalarySacrificeEmployerNi = false;
      }
    }
    if (payChanged) {
      Object.assign(
        update,
        isMistake
          ? { payCorrection: true }
          : { payPaidFrom: paidFrom ?? thisMonth, payCorrection: false },
      );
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
      {ukRules ? (
        <>
          <OptionList
            label={PAY_DETAILS.payFrequency}
            options={PAY_FREQUENCY_OPTIONS}
            value={frequency}
            onChange={(value) => {
              setFrequency(value);
              touch("payFrequency");
            }}
            testID={`${testID}-frequency`}
          />
          <OptionList
            label={PAY_DETAILS.payEntry}
            options={PAY_ENTRY_OPTIONS}
            value={entry}
            onChange={(value) => {
              setEntry(value);
              touch("payBasis");
            }}
            testID={`${testID}-basis`}
          />
          {hourly ? (
            <>
              <FormField label={PAY_DETAILS.hourlyRate} error={rateError ?? hourlyError}>
                <CurrencyInput
                  value={rate}
                  onValueChange={(value, text) => {
                    setRate(value);
                    setRateText(text);
                    touch("hourlyRate");
                  }}
                  accessibilityLabel={PAY_DETAILS.hourlyRate}
                  testID={`${testID}-hourly-rate`}
                />
              </FormField>
              <FormField label={PAY_DETAILS.usualHours} hint={hoursHint} error={hoursError}>
                <PercentInput
                  value={hours}
                  suffix="hours"
                  onValueChange={(value, text) => {
                    setHours(value);
                    setHoursText(text);
                    touch("usualHoursAWeek");
                  }}
                  accessibilityLabel={PAY_DETAILS.usualHours}
                  testID={`${testID}-hours`}
                />
              </FormField>
            </>
          ) : byPayDay ? (
            <FormField
              label={payDayAmountLabel(frequency)}
              hint={payDayAmountHint(amountYear, PAY_DAYS_A_YEAR[frequency])}
              error={amountError}
            >
              <CurrencyInput
                value={amount}
                onValueChange={(value, text) => {
                  setAmount(value);
                  setAmountText(text);
                  touch("payDayAmount");
                }}
                accessibilityLabel={payDayAmountLabel(frequency)}
                testID={`${testID}-pay-day-amount`}
              />
            </FormField>
          ) : (
            <FormField label={PAY_DETAILS.salary} hint={salaryHint} error={salaryError}>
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
          )}
        </>
      ) : (
        <FormField
          label={PAY_DETAILS.takeHome}
          hint={PAY_DETAILS.takeHomeHint}
          error={takeHomeError}
        >
          <CurrencyInput
            value={takeHome}
            onValueChange={(value, text) => {
              setTakeHome(value);
              setTakeHomeText(text);
              touch("monthlyTakeHome");
            }}
            accessibilityLabel={PAY_DETAILS.takeHome}
            testID={`${testID}-take-home`}
          />
        </FormField>
      )}
      {payChanged ? (
        <>
          {isMistake ? null : (
            <MonthYearField
              label={PAID_FROM.title}
              name={PAY_HISTORY_FORM.paidFrom}
              error={tried && monthProblem ? PAY_MONTH_PROBLEMS[monthProblem] : null}
              value={paidFrom}
              years={pastMonthYears(thisMonth)}
              pick={(next) => pickPastMonth(next, paidFrom, thisMonth)}
              emptyLabel={PAY_HISTORY_FORM.chooseMonth}
              onChange={setPaidFrom}
              testID={`${testID}-paid-from`}
            />
          )}
          {paidBefore ? (
            <Switch
              label={PAID_FROM.mistake}
              hint={PAID_FROM.mistakeHint}
              value={isMistake}
              onValueChange={setMistake}
              testID={`${testID}-mistake`}
            />
          ) : null}
        </>
      ) : null}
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
      {ukRules ? (
        <>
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
          <OptionList
            label={CONTRIBUTION_UNIT_LABEL}
            hint={canUseMonthly ? undefined : noSalaryForMonthly()}
            options={contributionUnitItems()}
            value={monthlyUnit ? "monthly" : "percent"}
            disabled={!canUseMonthly}
            variant="segmented"
            onChange={switchUnit}
            testID={`${testID}-pension-unit`}
          />
          <FormField label={pensionLabel} hint={pensionHint} error={pensionError}>
            {monthlyUnit ? (
              <CurrencyInput
                key="monthly"
                value={monthlyShown}
                onValueChange={(value, text) => {
                  setTypedMonthly({ value, text });
                  touch("pensionPercent");
                }}
                accessibilityLabel={pensionLabel}
                testID={`${testID}-pension-monthly`}
              />
            ) : (
              <PercentInput
                key="percent"
                value={pension}
                // The contract's PensionPercent keeps up to 4 decimal places.
                decimals={4}
                onValueChange={(value, text) => {
                  setPension(value);
                  setPensionText(text);
                  touch("pensionPercent");
                }}
                accessibilityLabel={pensionLabel}
                testID={`${testID}-pension`}
              />
            )}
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
        </>
      ) : null}
      {elsewhere.length > 0 ? (
        <View style={styles.elsewhere}>
          <Text textStyle="body.sm" color="secondary">
            {ukRules ? PAY_DETAILS.elsewhere : PAY_DETAILS.elsewhereOutsideUk}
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
