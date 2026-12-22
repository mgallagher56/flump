import { selectPayPage } from "@flump/finance-engine/pay";
import type { StoredProfile } from "@flump/finance-engine/pay";
import type { ParentalLeavePlannerProps } from "./ParentalLeavePlanner";

const noop = () => undefined;

/** £32,000 a year in England with no pension: the engine test's worked example. */
const page = (overrides: StoredProfile = {}) =>
  selectPayPage({
    profile: {
      employmentType: "employed",
      pensionPercent: 0,
      isSalarySacrifice: false,
      taxRegion: "ENGLAND",
      studentLoanPlans: [],
      ...overrides,
    },
    annualSalary: 32_000,
    taxYear: "2026/27",
  });

const TODAY = "2026-12-22";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const parentalLeavePlannerStates = {
  employed: { page: page(), today: TODAY, onOpenSavings: noop },
  /** Maternity Allowance only, with its amount to type. */
  selfEmployed: {
    page: page({ employmentType: "self-employed" }),
    today: TODAY,
    onOpenSavings: noop,
  },
  /** No Scottish rates for 2027/28 yet: every month before tax. */
  beforeTax: { page: page({ taxRegion: "SCOTLAND" }), today: TODAY, onOpenSavings: noop },
  /** Savings goals not open to the person: no link to them. */
  noGoals: { page: page(), today: TODAY },
} satisfies Record<string, ParentalLeavePlannerProps>;
