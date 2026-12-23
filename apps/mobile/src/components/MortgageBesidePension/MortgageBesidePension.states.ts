import { BESIDE_PENSION_START } from "./MortgageBesidePension";
import type { MortgageBesidePensionProps } from "./MortgageBesidePension";

const VALUES = { loanAmount: 200_000, interestRate: 4.5, remainingTerm: 25, overpayment: 200 };
/** A fixed day, so the tax year and the April 2029 change do not move with the clock. */
const TODAY = new Date(2026, 11, 22);

const base: MortgageBesidePensionProps = {
  values: VALUES,
  mortgageType: "repayment",
  onOverpaymentChange: () => undefined,
  inputs: BESIDE_PENSION_START,
  onInputsChange: () => undefined,
  // The plan's example D: £45,000 in England, salary sacrifice, no student loan.
  saved: {
    profile: {
      annualSalary: 45_000,
      employmentType: "employed",
      taxRegion: "ENGLAND",
      pensionPercent: 5,
      pensionEmployerPercent: 3,
      isSalarySacrifice: true,
      studentLoanPlans: [],
    },
    accounts: [],
    details: [],
  },
  today: TODAY,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const mortgageBesidePensionStates = {
  throughWork: base,
  /** Example A. No pay saved: only a pension of the person's own can be worked out. */
  ownPension: {
    ...base,
    saved: { profile: null, accounts: [], details: [] },
  },
  interestOnly: { ...base, mortgageType: "interest-only" },
  /** The overpaid mortgage ends before ten years are up. */
  endsWithMortgage: { ...base, values: { ...VALUES, loanAmount: 60_000, remainingTerm: 8 } },
  noAmount: { ...base, values: { ...VALUES, overpayment: 0 } },
} satisfies Record<string, MortgageBesidePensionProps>;
