/**
 * The words of "Overpay beside a pension" on the Mortgage page, read by web and the phone, so one
 * edit here changes both. UK only, behind the `overpayBesidePension` area.
 *
 * Advice policy: both sides get the same rows in the same order, no sentence says which total is
 * larger or by how much, and none changes with the result (R1, R2, R4). The figures come from the
 * engine (`selectMortgageBesidePension`); these functions only put them into words.
 */
import { formatDuration, formatRate } from "@flump/finance-engine/mortgage";
import {
  PENSION_GROWTH_RANGE_PCT,
  PENSION_RELIEF_MINIMUM_GBP,
  SACRIFICE_LIMIT_GBP,
} from "@flump/finance-engine/mortgage-beside-pension";
import type {
  MortgageBesidePension,
  MortgageBesidePensionGap,
  PensionPayIn,
} from "@flump/finance-engine/mortgage-beside-pension";
import { formatCurrency } from "@flump/format";
import { OVERPAID_MONEY, OVERPAY_CLEARS } from "./mortgage.js";
import { PENSION_ACCESS_LINES } from "./pensionAccess.js";

/** Whole pounds: "£30,240". */
const pounds = (value: number) => formatCurrency(value);
/** To the penny: "£277.78". */
const pence = (value: number) => formatCurrency(value, undefined, { fractionDigits: 2 });

export const BESIDE_PENSION = {
  inputs: "Amount and assumptions",
  results: "Overpaying the mortgage beside paying into a pension",
  monthly: "Less take-home pay each month",
  monthlyHint: "The same amount on both sides.",
  payIn: "How you would pay into the pension",
  growth: "Pension growth each year",
  growthHint: "An assumption you choose. It is the growth after charges.",
  withdrawalTax: "Tax when you take it out",
  withdrawalTaxHint: "An assumption you choose. It is charged on the part that is not tax-free.",
  years: "Years to compare",
  /** The quiet drawer round the tax rate and the years, which the results name anyway. */
  more: "Show the tax rate and years compared",
  /** Phone: the same drawer while open. */
  moreOpen: "Hide the tax rate and years compared",
  overpayTitle: "Overpaying the mortgage",
  pensionTitle: "Paying into a pension",
  /** Under both sides, always in view. */
  held: "The mortgage rate, tax rates and growth are held the same throughout. Real ones change.",
} as const;

export const PAY_IN_OPTIONS: Readonly<Record<PensionPayIn, string>> = {
  work: "Through work, the way you pay now",
  own: "Your own pension with basic rate tax relief added",
};

export const withdrawalTaxOption = (ratePct: number) =>
  ratePct === 0 ? "No tax" : `${formatRate(ratePct)} tax`;

const GAPS: Readonly<Record<MortgageBesidePensionGap, string>> = {
  "mortgage-details": "Add your balance, interest rate and years left to see both sides.",
  amount: "Choose an amount each month to see both sides.",
  cleared: OVERPAY_CLEARS,
  "work-details":
    "Add your salary, pension contribution and how it is taken from your pay to see both sides.",
  "pay-too-low": "This amount is more than your saved pay can cover. Try a smaller amount.",
  get "relief-limit"() {
    return `Tax relief is limited to your yearly pay, or ${pounds(PENSION_RELIEF_MINIMUM_GBP)} a year if that is higher. With the relief added, this amount is above that on your saved pay.`;
  },
  "annual-allowance":
    "With what already goes into your pension, this amount is above the standard annual allowance. Flump does not work out unused allowance from earlier years, or any charge.",
  "scottish-rates":
    "Scottish Income Tax rates for this year are not published yet, so there is no estimate.",
};
export const besidePensionGap = (gap: MortgageBesidePensionGap) => GAPS[gap];

export interface BesidePensionRow {
  id: "paid-in" | "relief" | "growth" | "tax";
  label: string;
  value: string;
}

export interface BesidePensionSide {
  id: "overpay" | "pension";
  title: string;
  totalLabel: string;
  total: string;
  rows: ReadonlyArray<BesidePensionRow>;
  /** Always in view under the rows, never behind a control. */
  lines: ReadonlyArray<string>;
}

type Ready = Extract<MortgageBesidePension, { status: "ready" }>;

/** The two sides, the mortgage first because this is the Mortgage page, whatever the figures. */
export function besidePensionSides(
  result: Ready,
  chosen: {
    payIn: PensionPayIn;
    /** The saved workplace contribution is salary sacrifice. Read only for `work`. */
    salarySacrifice: boolean;
    growthPct: number;
    withdrawalTaxPct: number;
    interestOnly: boolean;
    monthly: number;
  },
): readonly [BesidePensionSide, BesidePensionSide] {
  const { overpay, pension } = result;
  const after = `After ${formatDuration(result.months)}`;
  const reliefLabel =
    chosen.payIn === "work" ? "Added by lower deductions from pay" : "Added by tax relief";
  const taxLabel = `Tax at ${formatRate(chosen.withdrawalTaxPct)} when taken out`;
  return [
    {
      id: "overpay",
      title: BESIDE_PENSION.overpayTitle,
      totalLabel: chosen.interestOnly
        ? `${after}, less owed and lower interest payments (estimate)`
        : `${after}, less owed on the mortgage (estimate)`,
      total: pounds(overpay.total),
      rows: [
        { id: "paid-in", label: "Less take-home pay", value: pounds(overpay.paidIn) },
        { id: "relief", label: reliefLabel, value: pounds(0) },
        {
          id: "growth",
          label: chosen.interestOnly
            ? "Lower interest payments over the period"
            : "Interest not charged",
          value: pounds(overpay.interest),
        },
        { id: "tax", label: "Tax when taken out", value: pounds(0) },
      ],
      lines: [OVERPAID_MONEY, "Your lender may limit how much you can overpay without a charge."],
    },
    {
      id: "pension",
      title: BESIDE_PENSION.pensionTitle,
      totalLabel: `${after}, in the pension after tax (estimate)`,
      total: pounds(pension.total),
      rows: [
        { id: "paid-in", label: "Less take-home pay", value: pounds(pension.paidIn) },
        { id: "relief", label: reliefLabel, value: pounds(pension.relief) },
        {
          id: "growth",
          label: `Projected growth at ${formatRate(chosen.growthPct)} a year`,
          value: pounds(pension.growth),
        },
        {
          id: "tax",
          label: taxLabel,
          value: pension.tax > 0 ? `−${pounds(pension.tax)}` : pounds(0),
        },
      ],
      lines: [
        ...PENSION_ACCESS_LINES,
        `At ${formatRate(PENSION_GROWTH_RANGE_PCT.lower)} growth a year the total is ${pounds(pension.range.lower)}. At ${formatRate(PENSION_GROWTH_RANGE_PCT.higher)} it is ${pounds(pension.range.higher)}.`,
        ...payInLines(result, chosen),
        "A lower annual allowance applies to some people. This uses the standard one.",
      ],
    },
  ];
}

/** What goes in and what is left out. It follows how the pension is paid, never the result. */
function payInLines(
  { pension }: Ready,
  {
    payIn,
    salarySacrifice,
    monthly,
  }: { payIn: PensionPayIn; salarySacrifice: boolean; monthly: number },
): ReadonlyArray<string> {
  const goesIn = `${pence(pension.monthlyIn)} a month goes in for ${Number.isInteger(monthly) ? pounds(monthly) : pence(monthly)} less take-home pay.`;
  if (payIn === "own") {
    return [
      goesIn,
      "Not counted: the Child Benefit charge and extra relief that people who pay tax above the basic rate can claim.",
    ];
  }
  const countsLoan = salarySacrifice
    ? [
        "With salary sacrifice, lower pay also lowers student loan repayments. The amount going in counts that, but not the cost of repaying the loan more slowly.",
      ]
    : [];
  // A plan whose threshold is not published is left out of the sum, and its note says so.
  const loanLines = pension.notes.length > 0 ? pension.notes : countsLoan;
  return [
    goesIn,
    ...(pension.monthlyInFromRule === null
      ? []
      : [
          `From April 2029 it is ${pence(pension.monthlyInFromRule)} a month in this estimate. National Insurance is planned on pay given up above ${pounds(SACRIFICE_LIMIT_GBP)} a year. The law allowing it has passed, and the rules setting the limit are still to come.`,
        ]),
    ...loanLines,
    "Not counted: anything an employer adds, and the Child Benefit charge.",
  ];
}

/** Both totals for a screen reader, in the page's order and with nothing said between them. */
export const besidePensionAnnouncement = (sides: ReadonlyArray<BesidePensionSide>) =>
  sides.map((side) => `${side.title}. ${side.totalLabel}: ${side.total}.`).join(" ");
