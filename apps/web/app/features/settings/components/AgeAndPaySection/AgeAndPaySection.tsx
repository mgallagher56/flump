import { usesUkRules } from "@flump/api-contract";
import {
  CONTRIBUTION_UNIT_LABEL,
  contributionUnitItems,
  contributionUnitWords,
  hourlyPayHint,
  noSalaryForMonthly,
  PAY_DETAILS,
  payDayAmountHint,
  payDayAmountLabel,
  pensionContributionLabel,
  salaryPerPayDay,
} from "@flump/copy/pay";
import type { ContributionUnit, PayEntry } from "@flump/copy/pay";
import { PAY_HISTORY_FORM } from "@flump/copy/payHistory";
import { NOT_SET } from "@flump/copy/pension";
import { BIRTH_YEAR } from "@flump/copy/settings";
import {
  amountPerPayDay,
  annualFromPayDay,
  contributionMonthlyFromPercent,
  contributionMonthlyHint,
  contributionPercentFromMonthly,
  contributionPercentHint,
  EARLIEST_BIRTH_YEAR,
  getUkCalendarDate,
  heldPay,
  MAX_HOURLY_RATE,
  MAX_HOURS_A_WEEK,
  MAX_PAY_DAY_AMOUNT,
  parseBirthYear,
  PAY_DAYS_A_YEAR,
  apiPayFrequency,
  payFrequencyFromApi,
  salaryFromHourlyAnswers,
  samePay,
  savedPensionRate,
  ukCalendarYear,
} from "@flump/finance-engine";
import type { PayBasis, PayFrequency, SavedPayChange } from "@flump/finance-engine";
import { CalendarDays } from "@flump/icons/web";
import {
  ButtonLink,
  Card,
  CurrencyInput,
  controlProps,
  DecimalInput,
  FormField,
  PageSection,
  PercentInput,
  Select,
  Tabs,
  useOptionalToast,
  WholeNumberInput,
} from "@repo/ui";
import type { FormFieldControlState } from "@repo/ui";
import { useRef, useState } from "react";
import type { FC, FocusEvent, KeyboardEvent } from "react";
import { Link, useInRouterContext } from "react-router";
import { fieldGrid, sectionCard, statusText } from "~/components/structure/sectionLayout.styles";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { useUserProfile, writtenProfileVersion } from "~/hooks/useUserProfile";
import type { UserProfile, UserProfileUpdate } from "~/hooks/useUserProfile";
import { readPayHistory } from "~/services/payHistory";
import { optionValue } from "~/utils/optionValue";
import {
  EMPLOYMENT_TYPE_OPTIONS,
  PAY_ENTRY_OPTIONS,
  PAY_FREQUENCY_OPTIONS,
} from "../../profileOptions";
import { PaidFromNote } from "../PaidFromNote/PaidFromNote";
import {
  ageAndPayAnchor,
  numericField,
  pensionLinkRow,
  pensionUnitLabel,
  pensionUnitNote,
  pensionUnitRow,
} from "./AgeAndPaySection.styles";

const AGE_AND_PAY_SECTION_ID = "settings-age-and-pay";
export const AGE_AND_PAY_SAVED_MESSAGE = "Saved";
export const AGE_AND_PAY_SAVE_FAILED =
  "We could not save that change. Nothing has changed. Try again.";
const PENSION_HREF = "/app/pension";
const PENSION_FIELD_IDS = new Set(["pension-percent-input", "pension-employer-percent-input"]);

type EmploymentType = NonNullable<UserProfile["employmentType"]>;

/** The fields this section edits, as saved. A pension rate never answered is null ("Not set"). */
interface AgeAndPayValues {
  birthYear: number | null;
  employmentType: EmploymentType | null;
  annualSalary: number | null;
  /** Typed only outside the UK, where no take-home is worked out from the salary. */
  monthlyTakeHome: number | null;
  payFrequency: PayFrequency;
  payBasis: PayBasis;
  hourlyRate: number | null;
  usualHoursAWeek: number | null;
  /** Pay before tax for one pay day, when pay was typed that way; it sets the salary. */
  payDayAmount: number | null;
  pensionPercent: number | null;
  pensionEmployerPercent: number | null;
}

const valuesFromProfile = (profile: UserProfile): AgeAndPayValues => ({
  birthYear: profile.birthYear ?? null,
  employmentType: profile.employmentType ?? null,
  annualSalary: profile.annualSalary ?? null,
  monthlyTakeHome: profile.monthlyTakeHome ?? null,
  payFrequency: payFrequencyFromApi(profile),
  payBasis: profile.payBasis === "hourly" ? "hourly" : "salary",
  hourlyRate: profile.hourlyRate ?? null,
  usualHoursAWeek: profile.usualHoursAWeek ?? null,
  payDayAmount: profile.payDayAmount ?? null,
  // A stored 5% and 3% is the user's own choice (owner decision 3); only null is not set.
  pensionPercent: savedPensionRate(profile.pensionPercent),
  pensionEmployerPercent: savedPensionRate(profile.pensionEmployerPercent),
});

/** How the saved pay was typed: by the hour, as an amount per pay day, or as a yearly salary. */
const payEntryOf = (values: Pick<AgeAndPayValues, "payBasis" | "payDayAmount">): PayEntry =>
  values.payBasis === "hourly" ? "hourly" : values.payDayAmount !== null ? "pay-day" : "salary";

export interface AgeAndPaySectionProps {
  /** The saved profile: the one source of truth for age, salary and pension rates. */
  profile: UserProfile;
  /** Saves a change. Defaults to the shared profile's `updateProfile`; stories and tests inject one. */
  onSave?: (update: UserProfileUpdate) => Promise<void>;
  /** Today, for the year check and the age line. Tests pin it. */
  now?: Date;
}

interface PaidAnswer {
  entries: Array<SavedPayChange>;
  /** Whether the save added the row for the pay held now. */
  added: boolean;
  count: number;
  /** "YYYY-MM". */
  thisMonth: string;
}

/**
 * Your age and pay (UX Batch E): year of birth, salary and pension rates, the figures other pages
 * ask for. Same save model as the rest of the Profile page: a field saves when it is left or on
 * Enter, only if it changed, with a "Saved" toast; a failed save puts the saved value back and
 * says so on the card. Year of birth only, never a full date (E23 D-3-B), and no State Pension age
 * is worked out here (RD10: the user types their own on Retirement). Outside the UK pay is one
 * typed figure, the monthly take-home; the salary, pay basis and pension fields are UK ones.
 */
export const AgeAndPaySection: FC<AgeAndPaySectionProps> = ({ profile, onSave, now }) => {
  const { updateProfile } = useUserProfile();
  const save = onSave ?? updateProfile;
  const toast = useOptionalToast()?.toast;
  const { formatCurrency: formatPounds } = useFormatCurrency();

  // Outside a router (unit tests, stories) the link is a plain anchor.
  const inRouter = useInRouterContext();

  const ukRules = usesUkRules(profile.country);
  const currentYear = ukCalendarYear(now);
  const initial = valuesFromProfile(profile);
  // The hours log average (Pay page) the server uses over the usual hours; null with no log.
  const loggedHours = profile.loggedHoursAWeek ?? null;
  const hourlyYearFor = (rate: number, usual: number): number =>
    salaryFromHourlyAnswers({
      payBasis: "hourly",
      hourlyRate: rate,
      usualHoursAWeek: usual,
      loggedHoursAWeek: loggedHours,
    }) ?? 0;
  // What Flump is known to hold, and the changes still on their way to it, oldest first. `saved` is
  // the two together, so a failed save takes back its own change and no other's.
  const confirmed = useRef<AgeAndPayValues>(initial);
  const waiting = useRef<ReadonlyArray<Partial<AgeAndPayValues>>>([]);
  const saved = useRef<AgeAndPayValues>(initial);
  const [yearText, setYearText] = useState(initial.birthYear?.toString() ?? "");
  const [employmentType, setEmploymentType] = useState<EmploymentType | null>(
    initial.employmentType,
  );
  const [salary, setSalary] = useState<number | null>(initial.annualSalary);
  const [takeHome, setTakeHome] = useState<number | null>(initial.monthlyTakeHome);
  const [payFrequency, setPayFrequency] = useState<PayFrequency>(initial.payFrequency);
  const twiceAMonthHeld = useRef(initial.payFrequency === "twice-monthly");
  const [payEntry, setPayEntry] = useState<PayEntry>(payEntryOf(initial));
  const [hourlyRate, setHourlyRate] = useState<number | null>(initial.hourlyRate);
  const [hours, setHours] = useState<number | null>(initial.usualHoursAWeek);
  const [payDayAmount, setPayDayAmount] = useState<number | null>(initial.payDayAmount);
  const [employee, setEmployee] = useState<number | null>(initial.pensionPercent);
  const [employer, setEmployer] = useState<number | null>(initial.pensionEmployerPercent);
  // The latest typed figures, read on blur: the inputs emit their rounded value just before.
  const draft = useRef({
    salary,
    takeHome,
    employee,
    employer,
    hourlyRate,
    hours,
    payDayAmount,
  });
  const [yearError, setYearError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  // The history straight after a change of pay, to ask when it began. `count` starts it afresh.
  const [paid, setPaid] = useState<PaidAnswer | null>(null);
  const payChanges = useRef(0);
  const paidArea = useRef<HTMLDivElement>(null);
  // How the two contributions are entered. Only the percentage is stored: a pounds amount is
  // turned into a percentage of the saved salary as it is typed, and saved like a typed rate.
  const [unitChoice, setUnitChoice] = useState<ContributionUnit>("percent");
  // The pounds as typed, so the field does not jump while typing. Cleared (undefined) to show the
  // pounds worked out from the saved rate again.
  const [typedMonthly, setTypedMonthly] = useState<{
    employee?: number | null;
    employer?: number | null;
  }>({});

  const setField = (patch: Partial<AgeAndPayValues>) => {
    if ("pensionPercent" in patch || "pensionEmployerPercent" in patch) {
      setTypedMonthly((typed) => ({
        employee: "pensionPercent" in patch ? undefined : typed.employee,
        employer: "pensionEmployerPercent" in patch ? undefined : typed.employer,
      }));
    }
    if ("birthYear" in patch) {
      setYearText(patch.birthYear?.toString() ?? "");
    }
    if ("employmentType" in patch) {
      setEmploymentType(patch.employmentType ?? null);
    }
    if ("annualSalary" in patch) {
      setSalary(patch.annualSalary ?? null);
      draft.current.salary = patch.annualSalary ?? null;
    }
    if ("monthlyTakeHome" in patch) {
      setTakeHome(patch.monthlyTakeHome ?? null);
      draft.current.takeHome = patch.monthlyTakeHome ?? null;
    }
    if ("payFrequency" in patch && patch.payFrequency) {
      setPayFrequency(patch.payFrequency);
    }
    if ("hourlyRate" in patch) {
      setHourlyRate(patch.hourlyRate ?? null);
      draft.current.hourlyRate = patch.hourlyRate ?? null;
    }
    if ("usualHoursAWeek" in patch) {
      setHours(patch.usualHoursAWeek ?? null);
      draft.current.hours = patch.usualHoursAWeek ?? null;
    }
    if ("payDayAmount" in patch) {
      setPayDayAmount(patch.payDayAmount ?? null);
      draft.current.payDayAmount = patch.payDayAmount ?? null;
    }
    if ("pensionPercent" in patch) {
      setEmployee(patch.pensionPercent ?? null);
      draft.current.employee = patch.pensionPercent ?? null;
    }
    if ("pensionEmployerPercent" in patch) {
      setEmployer(patch.pensionEmployerPercent ?? null);
      draft.current.employer = patch.pensionEmployerPercent ?? null;
    }
  };

  /** `version`: the profile's as the save left it, or null to ask again after a change elsewhere. */
  const askPaidFrom = async (version: string | null) => {
    payChanges.current += 1;
    const count = payChanges.current;
    // Asked again, the old question stays until the new one is read: focus is on what holds it.
    if (version !== null) {
      setPaid(null);
    }
    // Nothing is asked when the history cannot be read: the pay itself is saved.
    const entries = await readPayHistory().catch((): null => null);
    const current = entries?.find((entry) => entry.current);
    if (count !== payChanges.current) {
      return;
    }
    if (!entries || !current) {
      setPaid(null);
      return;
    }
    // Pay put back as it was takes its new row away again: the one left has its own month.
    if (version === null || current.updatedAt === version) {
      const added = current.createdAt === version;
      setPaid({
        entries,
        added,
        count,
        thisMonth: getUkCalendarDate(now ?? new Date()).slice(0, 7),
      });
    }
  };

  /**
   * Saves one change. The saved copy moves first, so a second save that starts before this one
   * ends (Enter then leaving the field) is not repeated. On failure only this change goes back, to
   * what the other saves leave there.
   */
  const saveFields = async (patch: Partial<AgeAndPayValues>, sent: UserProfileUpdate) => {
    const settle = () => {
      waiting.current = waiting.current.filter((other) => other !== patch);
    };
    waiting.current = [...waiting.current, patch];
    saved.current = { ...saved.current, ...patch };
    setField(patch);
    setSaveError(null);
    try {
      await save(sent);
      const version = writtenProfileVersion();
      const before = heldPay(confirmed.current, ukRules);
      confirmed.current = { ...confirmed.current, ...patch };
      settle();
      toast?.({ title: AGE_AND_PAY_SAVED_MESSAGE, tone: "positive" });
      const after = heldPay(confirmed.current, ukRules);
      if (after && !samePay(before, after)) {
        void askPaidFrom(version);
      }
    } catch {
      settle();
      const shownEntry = payEntryOf(saved.current);
      saved.current = waiting.current.reduce<AgeAndPayValues>(
        (values, other) => ({ ...values, ...other }),
        confirmed.current,
      );
      const keys = Object.keys(patch) as Array<keyof AgeAndPayValues>;
      setField(Object.fromEntries(keys.map((key) => [key, saved.current[key]])));
      // Only when what is saved changes with it: a tab opened and not yet filled in stays open.
      if (payEntryOf(saved.current) !== shownEntry) {
        setPayEntry(payEntryOf(saved.current));
      }
      setSaveError(AGE_AND_PAY_SAVE_FAILED);
    }
  };

  /** Saves a change the server takes as it is; how often pay arrives has its own (`sentFrequency`). */
  const saveAsTyped = (patch: Partial<Omit<AgeAndPayValues, "payFrequency">>) =>
    saveFields(patch, patch);

  const commitYear = () => {
    const parsed = parseBirthYear(yearText, currentYear);
    if (parsed === "invalid") {
      setYearError(BIRTH_YEAR.outOfRange(EARLIEST_BIRTH_YEAR, currentYear));
      return;
    }
    setYearError(null);
    if (parsed === saved.current.birthYear) {
      return;
    }
    void saveAsTyped({ birthYear: parsed });
  };

  const commitSalary = () => {
    const value = draft.current.salary;
    if (value === saved.current.annualSalary) {
      return;
    }
    // The server also ends hourly pay and an amount per pay day here, so the saved copy does too.
    void saveFields(
      { annualSalary: value, payBasis: "salary", payDayAmount: null },
      { annualSalary: value },
    );
  };

  const commitTakeHome = () => {
    const value = draft.current.takeHome;
    if (value === saved.current.monthlyTakeHome) {
      return;
    }
    void saveAsTyped({ monthlyTakeHome: value });
  };

  /**
   * The frequency as the server takes it. Pay twice a month is named only once this page has held
   * it: the server keeps it when "monthly" comes alone, and an older backend knows no such field.
   */
  const sentFrequency = (value: PayFrequency): UserProfileUpdate => {
    twiceAMonthHeld.current = twiceAMonthHeld.current || value === "twice-monthly";
    const { payFrequency: frequency, paidTwiceAMonth } = apiPayFrequency(value);
    return twiceAMonthHeld.current
      ? { payFrequency: frequency, paidTwiceAMonth }
      : { payFrequency: frequency };
  };

  const commitPayFrequency = (value: PayFrequency) => {
    if (value === saved.current.payFrequency) {
      return;
    }
    // An amount per pay day stays as typed, so its yearly pay moves with the pay days. Sent with
    // the frequency: on its own the server would keep the salary and clear the amount.
    const amount = saved.current.payDayAmount;
    if (amount === null) {
      void saveFields({ payFrequency: value, payDayAmount: null }, sentFrequency(value));
      return;
    }
    void saveFields(
      {
        payBasis: "salary",
        payFrequency: value,
        payDayAmount: amount,
        annualSalary: annualFromPayDay(amount, value),
      },
      { payBasis: "salary", ...sentFrequency(value), payDayAmount: amount },
    );
  };

  /**
   * Pay typed per pay day saves once there is an amount: the server works the yearly salary out
   * from it and how often pay arrives (finance-engine `annualFromPayDay`), and the same rule here
   * keeps the salary the pension fields use in step. The frequency goes with the amount, so a
   * frequency save that failed just before cannot have it counted over other pay days. An empty
   * amount waits, nothing is saved.
   */
  const commitPayDay = () => {
    const amount = draft.current.payDayAmount;
    if (amount === null || amount === saved.current.payDayAmount) {
      return;
    }
    const frequency = saved.current.payFrequency;
    void saveFields(
      {
        payBasis: "salary",
        payFrequency: frequency,
        payDayAmount: amount,
        annualSalary: annualFromPayDay(amount, frequency),
      },
      { payBasis: "salary", ...sentFrequency(frequency), payDayAmount: amount },
    );
  };

  /**
   * Hourly pay saves once both the rate and the usual hours are in: the server then works the
   * yearly salary out from them, or from the hours log average when there is one (finance-engine
   * `salaryFromHourlyAnswers`), and the same rule here
   * keeps the salary the pension fields use in step. A half-filled pair waits, nothing is saved.
   */
  const commitHourly = () => {
    const { hourlyRate: rate, hours: weekHours } = draft.current;
    if (rate === null || weekHours === null) {
      return;
    }
    const unchanged =
      saved.current.payBasis === "hourly" &&
      rate === saved.current.hourlyRate &&
      weekHours === saved.current.usualHoursAWeek;
    if (unchanged) {
      return;
    }
    void saveFields(
      {
        payBasis: "hourly",
        hourlyRate: rate,
        usualHoursAWeek: weekHours,
        payDayAmount: null,
        annualSalary: hourlyYearFor(rate, weekHours),
      },
      { payBasis: "hourly", hourlyRate: rate, usualHoursAWeek: weekHours },
    );
  };

  /**
   * Back to a yearly salary saves at once and keeps the salary last worked out. The other two save
   * once their figures are in: hourly at once when a rate and hours are already saved, an amount
   * per pay day when it is typed.
   */
  const switchPayEntry = (next: string) => {
    const nextEntry = optionValue(PAY_ENTRY_OPTIONS, next);
    if (!nextEntry || nextEntry === payEntry) {
      return;
    }
    setPayEntry(nextEntry);
    if (nextEntry === "hourly") {
      commitHourly();
      return;
    }
    if (nextEntry === "pay-day" || payEntryOf(saved.current) === "salary") {
      return;
    }
    // The amount is named only when there is one to clear, so an older backend, which knows no
    // such field, still takes the change from hourly pay.
    void saveAsTyped(
      saved.current.payDayAmount === null
        ? { payBasis: "salary" }
        : { payBasis: "salary", payDayAmount: null },
    );
  };

  const commitEmploymentType = (value: EmploymentType | null) => {
    if (value === saved.current.employmentType) {
      return;
    }
    void saveAsTyped({ employmentType: value });
  };

  /**
   * Both rates save together once either is entered (as on the Pension page). A rate never
   * answered and left empty stays not set (null), never 0 or a stand-in. A rate that was set and
   * is emptied is not cleared by accident: it shows its saved value again. Typing 0 saves 0%.
   */
  const commitPension = () => {
    let { employee: own, employer: theirs } = draft.current;
    const restoreOwn = own === null && saved.current.pensionPercent !== null;
    const restoreTheirs = theirs === null && saved.current.pensionEmployerPercent !== null;
    if (restoreOwn || restoreTheirs) {
      own = own ?? saved.current.pensionPercent;
      theirs = theirs ?? saved.current.pensionEmployerPercent;
      setField({ pensionPercent: own, pensionEmployerPercent: theirs });
    }
    if (own === saved.current.pensionPercent && theirs === saved.current.pensionEmployerPercent) {
      return;
    }
    void saveAsTyped({ pensionPercent: own, pensionEmployerPercent: theirs });
  };

  /** Moving between the two rate fields is not leaving them: the pair saves once focus goes. */
  const leavePension = (event: FocusEvent<HTMLInputElement>) => {
    const next = event.relatedTarget;
    if (next instanceof Element && PENSION_FIELD_IDS.has(next.id)) {
      return;
    }
    commitPension();
  };

  const onEnter = (commit: () => void) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      commit();
    }
  };

  const salaryHint =
    payFrequency !== "monthly" && salary !== null && salary > 0
      ? salaryPerPayDay(amountPerPayDay(salary, payFrequency), payFrequency)
      : undefined;
  const hourlyYear =
    hourlyRate !== null && hours !== null ? hourlyYearFor(hourlyRate, hours) : null;
  // One figure a sentence; the yearly figure counts the hours in every week, holiday too.
  const hoursHint =
    hourlyYear === null
      ? PAY_DETAILS.hourlyPrompt
      : hourlyPayHint(
          hourlyYear,
          amountPerPayDay(hourlyYear, payFrequency),
          payFrequency,
          loggedHours !== null,
        );

  const payDayYear = payDayAmount === null ? null : annualFromPayDay(payDayAmount, payFrequency);

  const typedYear = parseBirthYear(yearText, currentYear);
  const ageHint =
    typeof typedYear === "number" ? BIRTH_YEAR.turns(currentYear - typedYear) : undefined;
  const ratesNotSet = saved.current.pensionPercent === null && employee === null;
  const employerNotSet = saved.current.pensionEmployerPercent === null && employer === null;

  // Pounds a month need a saved salary to turn into the stored percentage: without one the switch
  // stays on "% of salary" and says why. The saved rates apply to the whole salary.
  const basis = { annualSalary: saved.current.annualSalary };
  const canUseMonthly = (saved.current.annualSalary ?? 0) > 0;
  const unit: ContributionUnit = canUseMonthly ? unitChoice : "percent";
  const monthlyShown = (key: "employee" | "employer", percent: number | null) => {
    const typed = typedMonthly[key];
    if (typed !== undefined) {
      return typed;
    }
    const monthly = contributionMonthlyFromPercent(percent, basis);
    return monthly === null ? null : Math.round(monthly * 100) / 100;
  };
  const switchUnit = (next: string) => {
    const nextUnit = optionValue(contributionUnitItems(), next);
    if (!nextUnit) {
      return;
    }
    setTypedMonthly({});
    setUnitChoice(nextUnit);
  };
  /** The other form beside the one being entered, or "Not set" while the rate is not answered. */
  const contributionHint = (notSet: boolean, percent: number | null) => {
    if (notSet) {
      return NOT_SET;
    }
    if (unit === "monthly") {
      return contributionPercentHint(percent);
    }
    return contributionMonthlyHint(contributionMonthlyFromPercent(percent, basis), formatPounds);
  };

  const renderContributionInput = (
    key: "employee" | "employer",
    field: FormFieldControlState,
    testId: string,
    percent: number | null,
    setPercent: (value: number | null) => void,
  ) =>
    unit === "monthly" ? (
      <CurrencyInput
        {...controlProps(field)}
        className={numericField()}
        data-testid={testId}
        // A month of the whole salary is 100%, the most a rate can be.
        max={(saved.current.annualSalary ?? 0) / 12}
        min={0}
        value={monthlyShown(key, percent)}
        onBlur={leavePension}
        onKeyDown={onEnter(commitPension)}
        onValueChange={(monthly) => {
          setTypedMonthly((typed) => ({ ...typed, [key]: monthly }));
          const converted = contributionPercentFromMonthly(monthly, basis);
          draft.current[key] = converted;
          setPercent(converted);
        }}
      />
    ) : (
      <PercentInput
        {...controlProps(field)}
        className={numericField()}
        data-testid={testId}
        max={100}
        min={0}
        value={percent}
        onBlur={leavePension}
        onKeyDown={onEnter(commitPension)}
        onValueChange={(value) => {
          draft.current[key] = value;
          setPercent(value);
        }}
      />
    );
  const unitLabel = contributionUnitWords(unit);

  return (
    <PageSection
      className={ageAndPayAnchor()}
      description={
        ukRules
          ? "Your year of birth, employment type, pay and pension. Your pension, retirement, budget and tax pages use these."
          : "Your year of birth, employment type and take-home pay. Your budget uses your take-home pay."
      }
      headingId="age-and-pay-heading"
      icon={CalendarDays}
      id={AGE_AND_PAY_SECTION_ID}
      title="Your age and pay"
      tone="neutral"
    >
      <Card grain="standard" className={sectionCard()}>
        <div className={fieldGrid()}>
          <FormField
            error={yearError ?? undefined}
            hint={ageHint}
            id="birth-year-input"
            label={BIRTH_YEAR.label}
          >
            {(field) => (
              <WholeNumberInput
                {...controlProps(field)}
                autoComplete="bday-year"
                className={numericField()}
                data-testid="birth-year-input"
                pattern="[0-9]*"
                value={yearText === "" ? null : Number(yearText)}
                onBlur={commitYear}
                onValueChange={(year) => {
                  setYearText(year === null ? "" : String(year));
                  if (yearError) {
                    setYearError(null);
                  }
                }}
                onKeyDown={onEnter(commitYear)}
              />
            )}
          </FormField>
          <FormField id="employment-type-select" label={PAY_DETAILS.employmentType}>
            {(field) => (
              <Select
                {...controlProps(field)}
                data-testid="employment-type-select"
                options={EMPLOYMENT_TYPE_OPTIONS}
                value={employmentType ?? ""}
                onChange={(e) =>
                  commitEmploymentType(optionValue(EMPLOYMENT_TYPE_OPTIONS, e.target.value) || null)
                }
              />
            )}
          </FormField>
          {ukRules ? (
            <>
              <FormField id="pay-frequency-select" label={PAY_DETAILS.payFrequency}>
                {(field) => (
                  <Select
                    {...controlProps(field)}
                    data-testid="pay-frequency-select"
                    options={PAY_FREQUENCY_OPTIONS}
                    value={payFrequency}
                    onChange={(e) => {
                      const next = optionValue(PAY_FREQUENCY_OPTIONS, e.target.value);
                      if (next) {
                        commitPayFrequency(next);
                      }
                    }}
                  />
                )}
              </FormField>
              <div className={pensionUnitRow()}>
                <p aria-hidden="true" className={pensionUnitLabel()}>
                  {PAY_DETAILS.payEntry}
                </p>
                <Tabs
                  aria-label={PAY_DETAILS.payEntry}
                  items={[...PAY_ENTRY_OPTIONS]}
                  size="sm"
                  value={payEntry}
                  onValueChange={switchPayEntry}
                />
              </div>
              {payEntry === "hourly" ? (
                <>
                  <FormField id="hourly-rate-input" label={PAY_DETAILS.hourlyRate}>
                    {(field) => (
                      <CurrencyInput
                        {...controlProps(field)}
                        className={numericField()}
                        data-testid="hourly-rate-input"
                        max={MAX_HOURLY_RATE}
                        min={0}
                        value={hourlyRate}
                        onBlur={commitHourly}
                        onKeyDown={onEnter(commitHourly)}
                        onValueChange={(value) => {
                          draft.current.hourlyRate = value;
                          setHourlyRate(value);
                        }}
                      />
                    )}
                  </FormField>
                  <FormField hint={hoursHint} id="usual-hours-input" label={PAY_DETAILS.usualHours}>
                    {(field) => (
                      // Hours take quarters and halves (37.5).
                      <DecimalInput
                        {...controlProps(field)}
                        className={numericField()}
                        data-testid="usual-hours-input"
                        max={MAX_HOURS_A_WEEK}
                        min={0}
                        suffix="hours"
                        value={hours}
                        onBlur={commitHourly}
                        onKeyDown={onEnter(commitHourly)}
                        onValueChange={(value) => {
                          draft.current.hours = value;
                          setHours(value);
                        }}
                      />
                    )}
                  </FormField>
                </>
              ) : payEntry === "pay-day" ? (
                <FormField
                  hint={payDayAmountHint(payDayYear, PAY_DAYS_A_YEAR[payFrequency])}
                  id="pay-day-amount-input"
                  label={payDayAmountLabel(payFrequency)}
                >
                  {(field) => (
                    <CurrencyInput
                      {...controlProps(field)}
                      className={numericField()}
                      data-testid="pay-day-amount-input"
                      max={MAX_PAY_DAY_AMOUNT}
                      min={0}
                      value={payDayAmount}
                      onBlur={commitPayDay}
                      onKeyDown={onEnter(commitPayDay)}
                      onValueChange={(value) => {
                        draft.current.payDayAmount = value;
                        setPayDayAmount(value);
                      }}
                    />
                  )}
                </FormField>
              ) : (
                <FormField hint={salaryHint} id="annual-salary-input" label={PAY_DETAILS.salary}>
                  {(field) => (
                    <CurrencyInput
                      {...controlProps(field)}
                      className={numericField()}
                      data-testid="annual-salary-input"
                      min={0}
                      value={salary}
                      onBlur={commitSalary}
                      onKeyDown={onEnter(commitSalary)}
                      onValueChange={(value) => {
                        draft.current.salary = value;
                        setSalary(value);
                      }}
                    />
                  )}
                </FormField>
              )}
              <div className={pensionUnitRow()}>
                <p aria-hidden="true" className={pensionUnitLabel()}>
                  {CONTRIBUTION_UNIT_LABEL}
                </p>
                <Tabs
                  aria-label={CONTRIBUTION_UNIT_LABEL}
                  items={contributionUnitItems().map((item) => ({
                    ...item,
                    disabled: item.value === "monthly" && !canUseMonthly,
                  }))}
                  size="sm"
                  value={unit}
                  onValueChange={switchUnit}
                />
                {canUseMonthly ? null : (
                  <p
                    className={pensionUnitNote()}
                    data-testid="pension-unit-note"
                    id="pension-unit-note"
                  >
                    {noSalaryForMonthly()}
                  </p>
                )}
              </div>
              <FormField
                hint={contributionHint(ratesNotSet, employee)}
                id="pension-percent-input"
                label={pensionContributionLabel(unitLabel)}
              >
                {(field) =>
                  renderContributionInput(
                    "employee",
                    field,
                    "pension-percent-input",
                    employee,
                    setEmployee,
                  )
                }
              </FormField>
              <FormField
                hint={contributionHint(employerNotSet, employer)}
                id="pension-employer-percent-input"
                label={`Employer contribution (${unitLabel})`}
              >
                {(field) =>
                  renderContributionInput(
                    "employer",
                    field,
                    "pension-employer-percent-input",
                    employer,
                    setEmployer,
                  )
                }
              </FormField>
            </>
          ) : (
            <FormField
              hint={PAY_DETAILS.takeHomeHint}
              id="monthly-take-home-input"
              label={PAY_DETAILS.takeHome}
            >
              {(field) => (
                <CurrencyInput
                  {...controlProps(field)}
                  className={numericField()}
                  data-testid="monthly-take-home-input"
                  min={0}
                  value={takeHome}
                  onBlur={commitTakeHome}
                  onKeyDown={onEnter(commitTakeHome)}
                  onValueChange={(value) => {
                    draft.current.takeHome = value;
                    setTakeHome(value);
                  }}
                />
              )}
            </FormField>
          )}
        </div>
        {paid ? (
          <div className={sectionCard()} ref={paidArea} tabIndex={-1}>
            <PaidFromNote
              added={paid.added}
              entries={paid.entries}
              key={paid.count}
              onMovedOn={() => {
                toast?.({ title: PAY_HISTORY_FORM.changedElsewhere });
                // The button pressed goes with the old question.
                paidArea.current?.focus();
                void askPaidFrom(null);
              }}
              thisMonth={paid.thisMonth}
            />
          </div>
        ) : null}
        {ukRules ? (
          <p className={pensionLinkRow()}>
            Contribution method and pots:
            {inRouter ? (
              <ButtonLink
                asChild
                data-testid="age-and-pay-pension-link"
                id="age-and-pay-pension-link"
                size="sm"
                variant="link"
              >
                <Link to={PENSION_HREF}>Your pension</Link>
              </ButtonLink>
            ) : (
              <ButtonLink
                data-testid="age-and-pay-pension-link"
                href={PENSION_HREF}
                id="age-and-pay-pension-link"
                size="sm"
                variant="link"
              >
                Your pension
              </ButtonLink>
            )}
          </p>
        ) : null}
        {saveError ? (
          <p
            className={statusText({ tone: "danger" })}
            data-testid="age-and-pay-error"
            id="age-and-pay-error"
            role="alert"
          >
            {saveError}
          </p>
        ) : null}
      </Card>
    </PageSection>
  );
};
