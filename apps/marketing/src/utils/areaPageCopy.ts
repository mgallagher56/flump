// Words only the area pages show, apart from `featureAreas.ts`, which every page loads.

/**
 * The Retirement plan section on the Savings and retirement page (E42 S6c). Retirement
 * sits under Savings and retirement in the app. Flump sets no target and suggests no
 * contribution (copy guide 2.3, advice boundary R1 to R8).
 */
export const RETIREMENT_SECTION = {
  title: "Retirement plan",
  body: [
    "Set a target and see an estimate of your yearly income in retirement before tax and in today's prices. You can change the assumptions. It is an estimate, not a prediction.",
  ],
} as const;

/**
 * "Try it with your own numbers" (D9, plan section 4.4): the section's title and subtitle, and the
 * copy for the two debt calculators on Debt and borrowing (debt payoff and ISA or overpay mortgage),
 * one shown at a time under a toggle. The pay rise teaser on Income carries its own copy. The names
 * are the marketing site's own; the shared catalogue's do not change.
 */
export const TRY_IT = {
  title: "Try it with your own numbers",
  subtitle: "Nothing you enter here is saved. The starting figures are examples.",
  /** Names the toggle that shows one calculator at a time. */
  switcherLabel: "Choose a calculator",
  debtPayoff: {
    tab: "Debt payoff",
    title: "Two ways to pay off debts",
    /** One short sentence per way, the same weight for each. */
    methods: [
      "Highest rate first puts any extra on the debt with the highest interest rate.",
      "Smallest balance first puts any extra on the debt with the smallest balance.",
    ],
  },
  mortgageIsa: {
    tab: "ISA or overpay mortgage",
    lead: "If you have a mortgage",
    title: "Stocks and Shares ISA or overpay mortgage",
    line: "See the interest an overpayment could save beside what the same money could grow to in an ISA, at a rate you choose.",
  },
} as const;
