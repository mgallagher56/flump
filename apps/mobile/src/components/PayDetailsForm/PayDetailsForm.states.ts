import type { PayDetailsFormProps } from "./PayDetailsForm";

const noop = () => undefined;

const SAVED = {
  annualSalary: 32_000,
  payFrequency: "monthly",
  payBasis: "salary",
  hourlyRate: null,
  usualHoursAWeek: null,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 5,
  isSalarySacrifice: false,
} as const;

const thisMonth = "2026-11";

const ELSEWHERE = [
  { label: "Your age and pay on the website", onPress: noop },
  { label: "Open Your pension", onPress: noop },
];

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const payDetailsFormStates = {
  saved: { thisMonth, initial: SAVED, onSave: noop, onCancel: noop, elsewhere: ELSEWHERE },
  /** Outside the UK take-home pay is typed; a salary saved before is kept, not shown. */
  outsideUk: {
    thisMonth,
    initial: { ...SAVED, monthlyTakeHome: null },
    ukRules: false,
    onSave: noop,
    onCancel: noop,
    elsewhere: ELSEWHERE.slice(0, 1),
  },
  notSet: {
    thisMonth,
    initial: {
      annualSalary: null,
      payFrequency: "monthly",
      payBasis: "salary",
      hourlyRate: null,
      usualHoursAWeek: null,
      employmentType: "",
      taxRegion: "",
      studentLoanPlans: null,
      pensionPercent: null,
      isSalarySacrifice: null,
    },
    onSave: noop,
    onCancel: noop,
    elsewhere: ELSEWHERE,
  },
  twoPlans: {
    thisMonth,
    initial: { ...SAVED, studentLoanPlans: ["PLAN_1", "POSTGRAD"] },
    onSave: noop,
    onCancel: noop,
  },
  failed: {
    thisMonth,
    initial: SAVED,
    error: "We could not save that change. Nothing has changed. Try again.",
    onSave: noop,
    onCancel: noop,
  },
  /** Paid weekly at £12.50 an hour for 30 hours: £19,500 a year, £375 a week. */
  hourlyWeekly: {
    thisMonth,
    initial: {
      ...SAVED,
      annualSalary: 19_500,
      payFrequency: "weekly",
      payBasis: "hourly",
      hourlyRate: 12.5,
      usualHoursAWeek: 30,
    },
    onSave: noop,
    onCancel: noop,
  },
  /** Typed as £520 a week before tax: £27,040 a year. */
  perPayDay: {
    thisMonth,
    initial: { ...SAVED, annualSalary: 27_040, payFrequency: "weekly", payDayAmount: 520 },
    onSave: noop,
    onCancel: noop,
  },
  saving: { thisMonth, initial: SAVED, saving: true, onSave: noop, onCancel: noop },
  offline: { thisMonth, initial: SAVED, offline: true, onSave: noop, onCancel: noop },
  savesLater: { thisMonth, initial: SAVED, savesLater: true, onSave: noop, onCancel: noop },
} satisfies Record<string, PayDetailsFormProps>;
