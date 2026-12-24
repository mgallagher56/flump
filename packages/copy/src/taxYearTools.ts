/**
 * The words for looking across tax years on Self Assessment, read by the website and the phone:
 * the "Year by year" comparison, copying records from another tax year and deleting a year's
 * records. Kept apart from `selfAssessment.ts` so the website's page can load them with the parts
 * that use them.
 */
import type { TaxCalculationResult, TaxSource } from "@flump/finance-engine/self-assessment";

/** The result fields that hold an amount, so a line reads a number without a cast. */
type AmountField = {
  [K in keyof TaxCalculationResult]-?: TaxCalculationResult[K] extends number | undefined
    ? K
    : never;
}[keyof TaxCalculationResult];

/**
 * A line's figure. The Personal Allowance is the one before pension payments, as in the workings,
 * because everything those payments change is in the one relief line.
 */
const amountFor = (result: TaxCalculationResult, field: YearByYearLine["field"]): number => {
  if (field === "pensionRelief") {
    return result.pensionPayments.extraRelief;
  }
  return field === "personalAllowance"
    ? result.pensionPayments.allowanceWithout
    : (result[field] ?? 0);
};

export interface YearByYearLine {
  label: string;
  field: AmountField | "pensionRelief";
  /** Shown as an amount taken off. */
  takenOff?: boolean;
  /** The line the ones above it lead to. */
  total?: boolean;
}

export interface YearByYearGroup {
  heading: string;
  lines: ReadonlyArray<YearByYearLine>;
}

/** The comparison's lines, in the order the estimate is worked out. */
export const YEAR_BY_YEAR_GROUPS: ReadonlyArray<YearByYearGroup> = [
  {
    heading: "Rental property (whole property)",
    lines: [
      { label: "Rental income", field: "rentalIncomeGross" },
      { label: "Expenses, excluding interest", field: "rentalExpensesExclInterest" },
      { label: "Mortgage interest", field: "rentalMortgageInterest" },
      { label: "Profit after interest", field: "rentalProfitPostInterest", total: true },
    ],
  },
  {
    heading: "Self-employed",
    lines: [
      { label: "Turnover", field: "seIncomeGross" },
      { label: "Allowable expenses", field: "seExpenses" },
      { label: "Profit", field: "seProfit", total: true },
    ],
  },
  {
    heading: "Savings and investments",
    lines: [
      { label: "Taxable savings interest", field: "savingsInterestGross" },
      { label: "Dividends", field: "dividendIncomeGross" },
    ],
  },
  {
    heading: "Tax",
    lines: [
      { label: "Salary through PAYE", field: "effectivePayeSalary" },
      { label: "Total income", field: "totalGrossIncome" },
      { label: "Personal Allowance", field: "personalAllowance" },
      {
        label: "Tax credit for mortgage interest (Section 24)",
        field: "rentalPropertyTaxCredit",
        takenOff: true,
      },
      { label: "Extra tax relief on pension payments", field: "pensionRelief", takenOff: true },
      { label: "Estimated tax bill", field: "netAdditionalTaxToPay", total: true },
    ],
  },
];

/** The groups to show: the pension relief line only when a year has some to show. */
export const yearByYearGroups = (
  results: Readonly<Partial<Record<string, TaxCalculationResult>>>,
): ReadonlyArray<YearByYearGroup> =>
  Object.values(results).some((result) => (result?.pensionPayments.extraRelief ?? 0) > 0)
    ? YEAR_BY_YEAR_GROUPS
    : YEAR_BY_YEAR_GROUPS.map((group) => ({
        ...group,
        lines: group.lines.filter((line) => line.field !== "pensionRelief"),
      }));

export const YEAR_BY_YEAR = {
  title: "Year by year",
  description:
    "Compare tax years side by side using the records you have entered. The highlighted column is the year selected above.",
  /** Phone, where the years wrap under each line. */
  descriptionPhone:
    "Compare tax years side by side using the records you have entered. The highlighted year is the one selected above.",
  caption: "Income and tax by tax year",
  section: "Section",
  allSections: "All sections",
  line: "Line",
  /** A year whose estimate depends on a fact that is not set. */
  notSet: "Not set",
  /** A year whose rates for this person are not published. A line under the figures says why. */
  notAvailable: "Not available",
} as const;

export type YearByYearCell =
  | { kind: "amount"; value: number }
  | { kind: "notSet" }
  | { kind: "salaryNotSet" }
  | { kind: "notAvailable" };

/** One line's figure for one year. A year with no estimate is said in words, never as £0. */
export function yearByYearCell(
  line: YearByYearLine,
  year: {
    result: TaxCalculationResult | undefined;
    refused: boolean;
    /** A saved salary of 0 is known, so it shows £0. */
    salaryKnown: boolean;
  },
): YearByYearCell {
  if (year.refused) {
    return { kind: "notAvailable" };
  }
  const value = year.result ? amountFor(year.result, line.field) : 0;
  if (line.field === "effectivePayeSalary" && !(year.result && (value || year.salaryKnown))) {
    return { kind: "salaryNotSet" };
  }
  if (!year.result) {
    return { kind: "notSet" };
  }
  return { kind: "amount", value: line.takenOff ? 0 - value : value };
}

/** Why a year is not available, once for each reason. */
export const yearByYearNotes = (
  years: ReadonlyArray<string>,
  refused: Readonly<Partial<Record<string, string>>>,
): Array<string> => [...new Set(years.flatMap((year) => refused[year] ?? []))];

export const COPY_TAX_YEAR = {
  title: "Copy records from another tax year",
  description:
    "Copy regular income and expenses from an earlier tax year. You can change each amount before you save.",
  from: "Copy from",
  to: "Copy to",
  source: "Income source",
  regularOnly: "Regular records only",
  regularOnlyHint: "Leaves out one-off records.",
  changeBy: "Change selected amounts by",
  records: "Records to copy",
  selectAll: "Select all records",
  salarySkipped: "Salary records are not copied. Your salary comes from your profile.",
  unlistedSkipped:
    "Records without a category from the list are not copied. Edit them to choose one.",
  nothingChosen: "Select at least one record to copy.",
  cancel: "Cancel",
  copy: "Copy records",
  /** Web. */
  savedEarlier:
    "An earlier copy did go through, in full or in part, so we have not copied these again. Close this and check your records before you copy anything else.",
  /** Phone. */
  failed:
    "We could not copy those records. Check your records before you try again, so none are added twice.",
  /** Phone. */
  alreadyCopied:
    "An earlier try did copy some records. Check them, untick any you do not want twice, then copy again.",
} as const;

export const COPY_SOURCE_OPTIONS: ReadonlyArray<{ value: TaxSource | "all"; label: string }> = [
  { value: "all", label: "All sources" },
  { value: "rental", label: "Rental property only" },
  { value: "self-employed", label: "Self-employed only" },
  { value: "paye", label: "PAYE employment only" },
  { value: "savings", label: "Savings and dividends only" },
];

/** The buttons that change every selected amount from the one saved. */
export const COPY_CHANGES = [
  { pct: 0, label: "0% (no change)" },
  { pct: 2, label: "+2%" },
  { pct: 5, label: "+5%" },
] as const;

export const nothingToCopy = (taxYear: string) => `No records in ${taxYear} match these choices.`;
export const copyRecordName = (name: string) => `Copy ${name}`;
export const newNameFor = (name: string) => `New name for ${name}`;
export const newAmountFor = (name: string) => `New amount for ${name}`;
export const amountIn = (taxYear: string) => `Amount in ${taxYear}`;

const count = new Intl.NumberFormat("en-GB");

/** Phone. "3 of 4 records selected to copy into 2026/27." The website bolds parts of it. */
export const selectedToCopy = (selected: number, total: number, taxYear: string) =>
  `${count.format(selected)} of ${count.format(total)} records selected to copy into ${taxYear}.`;

/** Phone. A long copy that stopped part way. */
export const copiedPart = (copied: number, total: number) =>
  `We copied ${copied} of ${total} records. Check your records before you try again, so none are added twice.`;

/** Web. A long copy that stopped part way: the same copy sent again adds only what is missing. */
export const finishCopying = (copied: number, total: number) =>
  `We copied ${count.format(copied)} of ${count.format(total)} records. To finish, choose ${COPY_TAX_YEAR.copy} again without changing anything. None will be added twice.`;

/** Web. As `finishCopying`, when the rest was refused for what it holds. */
export const restNotCopied = (copied: number, total: number) =>
  `We copied ${count.format(copied)} of ${count.format(total)} records, but could not save the rest. Check their names and amounts, then choose ${COPY_TAX_YEAR.copy} again. None will be added twice.`;

/** Phone. What the page says after a copy. */
export const recordsCopied = (n: number, taxYear: string) =>
  `${count.format(n)} ${n === 1 ? "record" : "records"} copied into ${taxYear}`;

export const DELETE_TAX_YEAR = {
  confirm: "Delete records",
  /** Phone. */
  failed: "We could not delete those records. Try again.",
} as const;

/** Phone. The website sets the numbers in tabular figures, so it builds its own. */
export const deleteTaxYearTitle = (n: number, taxYear: string) =>
  `Delete all ${count.format(n)} records for ${taxYear}?`;
/** Phone, as `deleteTaxYearTitle`. */
export const deleteTaxYearMessage = (n: number, taxYear: string) =>
  `Deletes the ${count.format(n)} records dated in ${taxYear}. Records that started in an earlier year and repeat into this one are kept. This cannot be undone.`;
/** Phone. Some records went before the rest failed. */
export const deletedPart = (deleted: number, total: number) =>
  `We deleted ${count.format(deleted)} of ${count.format(total)} records. Try again to delete the rest.`;
/** Phone. What the page says after. */
export const recordsDeleted = (taxYear: string) => `Records for ${taxYear} deleted`;

/** The tick that ends the records copied from, shown when copying to a later year. */
export const endEarlierRecords = (targetYear: string): string =>
  `End the earlier records on 31 March ${targetYear.slice(0, 4)}, so nothing counts twice`;
