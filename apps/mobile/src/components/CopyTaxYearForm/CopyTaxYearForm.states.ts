import type { CopyTaxYearFormProps } from "./CopyTaxYearForm";

const noop = () => {};

const rent: CopyTaxYearFormProps["records"][number] = {
  id: "rent",
  name: "Flat rent 2025/26",
  source: "rental",
  type: "income",
  category: "rental_income",
  amount: 1000,
  frequency: "monthly",
  date: "2025-04-06",
  endDate: null,
  notes: null,
};

const insurance: CopyTaxYearFormProps["records"][number] = {
  ...rent,
  id: "insurance",
  name: "Landlord insurance",
  type: "expense",
  category: "rent_rates_insurance",
  amount: 240.5,
  frequency: "annual",
};

const base: CopyTaxYearFormProps = {
  records: [rent, insurance],
  years: ["2025/26", "2026/27"],
  currentTaxYear: "2026/27",
  taxYear: "2026/27",
  onCopy: noop,
  onCancel: noop,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const copyTaxYearFormStates = {
  twoRecords: base,
  salaryLeftOut: {
    ...base,
    records: [
      rent,
      { ...rent, id: "salary", name: "Salary", source: "paye", category: "paye_salary" },
    ],
  },
  nothingToCopy: { ...base, records: [] },
  failed: {
    ...base,
    error:
      "We could not copy those records. Check your records before you try again, so none are added twice.",
  },
  saving: { ...base, saving: true },
  offline: { ...base, offline: true },
} satisfies Record<string, CopyTaxYearFormProps>;
