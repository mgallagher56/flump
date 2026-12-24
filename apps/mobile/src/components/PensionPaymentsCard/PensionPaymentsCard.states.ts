import { selectSelfAssessmentPage } from "@flump/finance-engine/self-assessment";
import type { PensionPaymentsSummary } from "@flump/finance-engine/self-assessment";
import type { PensionPaymentsCardProps } from "./PensionPaymentsCard";

const noop = () => undefined;

const oneOff = { frequency: "one-off", date: "2026-06-01", endDate: null, notes: null } as const;

/** 2026/27 with self-employed income and one payment into a SIPP, worked out by the engine. */
const year = (income: number, paid: number): PensionPaymentsSummary => {
  const { pension } = selectSelfAssessmentPage({
    records: [
      {
        ...oneOff,
        id: "work",
        name: "Design work",
        source: "self-employed",
        type: "income",
        category: "self_employed_income",
        amount: income,
      },
      {
        ...oneOff,
        id: "sipp",
        name: "SIPP",
        source: "savings",
        type: "expense",
        category: "personal_pension",
        amount: paid,
      },
    ],
    accounts: [],
    facts: {
      annualSalary: null,
      employmentType: "self-employed",
      taxRegion: "ENGLAND",
      isSalarySacrifice: null,
    },
    chosenYear: null,
    currentTaxYear: "2026/27",
  });
  if (!pension) {
    throw new Error("the year has a pension payment");
  }
  return pension;
};

// The £1,000 trading allowance comes off the income: profits of £60,000 and £20,000.
const extraRelief = year(61_000, 8000);

export const pensionPaymentsCardStates = {
  higherRate: { payments: extraRelief, onAdd: noop },
  /** £24,000 paid is £30,000 with the top-up, and only £20,000 of it counts. */
  overTheLimit: { payments: year(21_000, 24_000), onAdd: noop },
  noEstimate: { payments: { ...extraRelief, note: null }, onAdd: noop },
} satisfies Record<string, PensionPaymentsCardProps>;
