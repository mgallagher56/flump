import type { StepTotal } from "../../features/onboarding/stepTotal";
import type { OnboardingTotalProps } from "./OnboardingTotal";

const pay: StepTotal = {
  label: "Monthly take-home pay",
  value: 2213,
  estimated: true,
  refusal: null,
  parts: [
    { kind: "kept", label: "You keep", value: 2213, shown: false },
    { kind: "tax", label: "Tax and National Insurance", value: 453, shown: true },
  ],
  notes: ["Before any pension contribution"],
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const onboardingTotalStates = {
  pay: { total: pay },
  notSet: { total: { ...pay, value: null, parts: [], notes: [] } },
  typed: { total: { ...pay, estimated: false, typed: true, parts: [], notes: [] } },
  short: {
    total: {
      ...pay,
      label: "Short each month",
      value: 187,
      parts: [
        { kind: "home", label: "Rent", value: 1400, shown: true },
        { kind: "other", label: "Other", value: 1000, shown: true },
      ],
      notes: ["£2,213 comes in and £2,400 goes out."],
    },
  },
  netWorth: {
    total: {
      label: "Net worth",
      value: 3800,
      estimated: false,
      refusal: null,
      compared: true,
      parts: [
        { kind: "kept", label: "What you have", value: 5000, shown: true },
        { kind: "owed", label: "What you owe", value: 1200, shown: true },
      ],
      notes: [],
    },
  },
  refused: {
    total: {
      ...pay,
      value: null,
      parts: [],
      notes: [],
      refusal: "Scottish income tax rates for 2027 to 2028 are not published yet.",
    },
  },
  brief: { total: pay, detail: "brief" },
  figure: { total: pay, detail: "figure" },
} satisfies Record<string, OnboardingTotalProps>;
