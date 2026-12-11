import type { PayDetailsFormProps } from "./PayDetailsForm";

const noop = () => undefined;

const SAVED = {
  annualSalary: 32_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 5,
  isSalarySacrifice: false,
} as const;

const ELSEWHERE = [
  { label: "Your age and pay on the website", onPress: noop },
  { label: "Open Your pension", onPress: noop },
];

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const payDetailsFormStates = {
  saved: { initial: SAVED, onSave: noop, onCancel: noop, elsewhere: ELSEWHERE },
  notSet: {
    initial: {
      annualSalary: null,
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
    initial: { ...SAVED, studentLoanPlans: ["PLAN_1", "POSTGRAD"] },
    onSave: noop,
    onCancel: noop,
  },
  failed: {
    initial: SAVED,
    error: "We could not save that change. Nothing has changed. Try again.",
    onSave: noop,
    onCancel: noop,
  },
  saving: { initial: SAVED, saving: true, onSave: noop, onCancel: noop },
  offline: { initial: SAVED, offline: true, onSave: noop, onCancel: noop },
  savesLater: { initial: SAVED, savesLater: true, onSave: noop, onCancel: noop },
} satisfies Record<string, PayDetailsFormProps>;
