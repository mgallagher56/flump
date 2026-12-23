import { BESIDE_PENSION_START } from "../MortgageBesidePension/MortgageBesidePension";
import type { MortgageWhatIfProps } from "./MortgageWhatIf";

const noop = () => {};

/** The home owner's mortgage (personas.ts HOMEOWNER): £186,000 at 4.5% with 218 months left. */
const SAVED = { loanAmount: 186_000, interestRate: 4.5, remainingTerm: 218 / 12, overpayment: 0 };
/** A fixed month, so the table and the fix end do not move with the clock. */
const TODAY = new Date(2026, 10, 20);

const base = {
  values: SAVED,
  saved: SAVED,
  onChange: noop,
  mortgageType: "repayment",
  fixEnd: null,
  currentPayment: 1250,
  tool: "overpayment",
  onToolChange: noop,
  delta: 1,
  onDeltaChange: noop,
  overpayOrSave: { label: "Overpay or save", onPress: noop },
  today: TODAY,
} as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const mortgageWhatIfStates = {
  /** Overpay at £0: the prompt and the rate assumption. */
  overpay: base,
  /** £200 extra a month. */
  overpaying: { ...base, values: { ...SAVED, overpayment: 200 } },
  /** Rate change, 1 point either way, from a fixed rate ending in 20 months. */
  rateChange: {
    ...base,
    tool: "rate-change",
    fixEnd: { date: "2028-07-20", monthsRemaining: 20, ended: false },
  },
  /** With the pension comparison's area on: the third tool in the list, open. */
  besidePension: {
    ...base,
    values: { ...SAVED, overpayment: 200 },
    tool: "beside-pension",
    besidePension: {
      saved: { profile: null, accounts: [], details: [] },
      inputs: BESIDE_PENSION_START,
      onInputsChange: noop,
    },
  },
  /** No rate saved: each tool says what to add. */
  missing: {
    ...base,
    values: { ...SAVED, interestRate: 0 },
    saved: { ...SAVED, interestRate: 0 },
  },
} satisfies Record<string, MortgageWhatIfProps>;
