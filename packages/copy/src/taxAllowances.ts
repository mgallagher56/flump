/**
 * The words of "Your tax allowances" on the Savings page (UK), read by web and the phone
 * (`TaxAllowances` in each), so one edit here changes both.
 *
 * Facts about what the saved figures use, the same for every reader (advice policy R1, R2): never
 * what is left, how long there is to use it, or what to do. Wording ruled by `fable-decider`,
 * 22 December 2026. The figures come from the engine (`selectTaxAllowances`); nothing here works
 * one out.
 */
import type {
  IncomeAllowanceKnown,
  IncomeAllowanceUse,
  TaxAllowances,
} from "@flump/finance-engine/savings";
import { formatCurrency } from "@flump/format";

/** Whole pounds: "£6,600". */
const pounds = (value: number) => formatCurrency(value);

export const TAX_ALLOWANCES = {
  title: "Your tax allowances",
  /** The list's name for a screen reader. */
  listLabel: "Allowances used this tax year",
  working: "How this is worked out",
  isa: "ISA allowance",
  savingsInterest: "Personal Savings Allowance",
  dividends: "Dividend allowance",
  notWorkedOut: "Not worked out",
  noAllowance: "No allowance at this income",
} as const;

/** "What Flump can work out for the 2026 to 2027 tax year, from your saved figures." */
export function allowancesIntro({ taxYear }: TaxAllowances) {
  const start = Number.parseInt(taxYear, 10);
  return `What Flump can work out for the ${start} to ${start + 1} tax year, from your saved figures.`;
}

export interface AllowanceRow {
  id: "isa" | "savings-interest" | "dividends";
  label: string;
  /** "£600 of £1,000", or words when there is no amount: never £0 for something unknown. */
  figure: string;
  note: string;
}

const ofAllowance = (used: number, allowance: number) => `${pounds(used)} of ${pounds(allowance)}`;

function isaRow({ isa }: TaxAllowances): AllowanceRow {
  const row = { id: "isa", label: TAX_ALLOWANCES.isa } as const;
  if (isa.used === null || isa.paidIn === null) {
    return {
      ...row,
      figure: TAX_ALLOWANCES.notWorkedOut,
      note: isa.closedThisTaxYear
        ? "You closed an ISA this tax year, so what you paid in is not known."
        : "No monthly saving is set on an adult ISA.",
    };
  }
  return {
    ...row,
    figure: ofAllowance(isa.used, isa.allowance),
    note:
      isa.paidIn > isa.allowance
        ? `Your monthly saving since 6 April comes to ${pounds(isa.paidIn)}. The allowance is ${pounds(isa.allowance)}.`
        : "Paid in from your monthly saving since 6 April.",
  };
}

/** The words that differ between interest and dividends. */
interface IncomeWords {
  noRecords: string;
  salary: string;
  estimate: string;
  covered: (recorded: number) => string;
  above: (amount: number) => string;
}

const INTEREST: IncomeWords = {
  noRecords: "No taxable interest is recorded for this tax year.",
  salary: "Flump needs your salary to know which tax band your interest falls in.",
  estimate:
    "Estimate for the whole tax year based on the interest in your Self Assessment records.",
  covered: (recorded) =>
    `Your recorded interest of ${pounds(recorded)} falls within your Personal Allowance or the starting rate for savings.`,
  above: (amount) => `${pounds(amount)} more interest is above the allowance in this estimate.`,
};

const DIVIDENDS: IncomeWords = {
  noRecords: "No taxable dividends are recorded for this tax year.",
  salary:
    "Flump needs your salary to work out how much of your dividends the Personal Allowance covers.",
  estimate:
    "Estimate for the whole tax year based on the dividends in your Self Assessment records.",
  covered: (recorded) =>
    `Your recorded dividends of ${pounds(recorded)} fall within your Personal Allowance.`,
  above: (amount) => `${pounds(amount)} more in dividends is above the allowance in this estimate.`,
};

function unknownReason(use: Exclude<IncomeAllowanceUse, IncomeAllowanceKnown>, words: IncomeWords) {
  switch (use.status) {
    case "unavailable":
      return "Your Self Assessment records could not be loaded.";
    case "noRecords":
      return words.noRecords;
    case "refused":
      return use.notice;
    default:
      return use.missing.includes("annualSalary")
        ? words.salary
        : "Flump needs your self-employed income for this tax year first.";
  }
}

function incomeRow(
  row: Pick<AllowanceRow, "id" | "label">,
  use: IncomeAllowanceUse,
  words: IncomeWords,
  noAllowanceAbove: number,
): AllowanceRow {
  if (use.status !== "known") {
    return { ...row, figure: TAX_ALLOWANCES.notWorkedOut, note: unknownReason(use, words) };
  }
  if (use.allowance === 0) {
    return {
      ...row,
      figure: TAX_ALLOWANCES.noAllowance,
      note: `The Personal Savings Allowance is ${pounds(0)} when taxable income is over ${pounds(noAllowanceAbove)}.`,
    };
  }
  const figure = ofAllowance(use.used, use.allowance);
  if (use.parts.allowance === 0) {
    return { ...row, figure, note: words.covered(use.parts.recorded) };
  }
  return {
    ...row,
    figure,
    note: use.above >= 1 ? `${words.estimate} ${words.above(use.above)}` : words.estimate,
  };
}

/** The three rows, always in this order. */
export const allowanceRows = (allowances: TaxAllowances): Array<AllowanceRow> => [
  isaRow(allowances),
  incomeRow(
    { id: "savings-interest", label: TAX_ALLOWANCES.savingsInterest },
    allowances.savingsInterest,
    INTEREST,
    allowances.savingsAllowance.noneAbove,
  ),
  incomeRow(
    { id: "dividends", label: TAX_ALLOWANCES.dividends },
    allowances.dividends,
    DIVIDENDS,
    allowances.savingsAllowance.noneAbove,
  ),
];

/** What is and is not counted, always in view under the rows. */
export const allowanceNotes = ({ capitalGainsExemptAmount }: TaxAllowances): Array<string> => [
  "The ISA figure counts your monthly saving only: lump sums and transfers are not in it. Junior ISAs and children's accounts are not counted.",
  "Monthly records count for every month to 5 April, including months still to come.",
  "Pension payments count only if they are in your Self Assessment records. Gift Aid is not counted. Either can change which Personal Savings Allowance applies.",
  "Interest and dividends inside an ISA are not counted. Joint account interest counts as you recorded it.",
  ...(capitalGainsExemptAmount === null
    ? []
    : [
        `Capital Gains Tax has a tax-free amount of ${pounds(capitalGainsExemptAmount)} a year. Flump does not record sales or gains, so it is not shown.`,
      ]),
];

/** "Interest recorded: £4,000. Personal Allowance: £0. ..." The parts add up to the first amount. */
function partsLine(name: string, use: IncomeAllowanceUse, allowance: string, startingRate = false) {
  if (use.status !== "known") {
    return [];
  }
  const { parts } = use;
  const pence = Object.values(parts).some((value) => !Number.isInteger(value));
  const money = (value: number) =>
    formatCurrency(value, undefined, { fractionDigits: pence ? 2 : 0 });
  const covered = [
    `${money(parts.personalAllowance)} by the Personal Allowance`,
    ...(startingRate ? [`${money(parts.startingRate)} by the starting rate for savings`] : []),
    `${money(parts.allowance)} by the ${allowance}`,
  ];
  return [
    `${name} recorded: ${money(parts.recorded)}. Covered: ${covered.join(", ")}. Above: ${money(parts.above)}.`,
  ];
}

/** "How this is worked out": each figure's sum, then the rules behind them. */
export function allowanceWorking(allowances: TaxAllowances): Array<string> {
  const { isa, savingsInterest, dividends, savingsAllowance } = allowances;
  return [
    ...(isa.used !== null && isa.working.kind === "formula" ? [isa.working.sentence] : []),
    ...partsLine("Interest", savingsInterest, TAX_ALLOWANCES.savingsInterest, true),
    ...partsLine("Dividends", dividends, "dividend allowance"),
    `The Personal Savings Allowance is ${pounds(savingsAllowance.basic)} for basic rate taxpayers and ${pounds(savingsAllowance.higher)} for higher rate taxpayers.`,
    "If you pay Scottish Income Tax, the Personal Savings Allowance still follows the UK rate bands.",
    "The Personal Allowance is set against the income where it lowers the tax in this estimate the most. Where the tax is the same either way, Flump sets it against earnings, then interest, then dividends.",
  ];
}
