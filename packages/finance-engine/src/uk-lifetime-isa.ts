export interface UkLifetimeIsaRules {
  /** The most one person can pay in a tax year, across all their Lifetime ISAs. */
  yearlyPaymentLimitGbp: number;
  /** The government bonus, as a share of what is paid in. */
  bonusRate: number;
  /** Nothing can be paid in, and no bonus is earned, from this birthday. */
  paymentsEndAge: number;
  /** Money can be taken out for any reason without a charge from this birthday. */
  freeAccessAge: number;
  /** When an independent decider last read the sources (ISO date), and who. */
  checkedOn: string;
  checkedBy: string;
}

/** https://www.gov.uk/lifetime-isa, working in docs/tax-sources/lifetime-isa.md */
export const UK_LIFETIME_ISA_RULES: UkLifetimeIsaRules = {
  yearlyPaymentLimitGbp: 4000,
  bonusRate: 0.25,
  paymentsEndAge: 50,
  freeAccessAge: 60,
  checkedOn: "2026-12-23",
  checkedBy: "fable-decider",
};

/** Whether a stored account is a Lifetime ISA. */
export const isLifetimeIsa = (account: { accountSubtype?: string | null }): boolean =>
  account.accountSubtype === "lifetime_isa";
