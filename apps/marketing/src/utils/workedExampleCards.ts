import { WORKED_EXAMPLES, WORKED_EXAMPLES_TAX_YEAR } from "@flump/finance-engine/worked-examples";

/** One line of a worked example's table: one value, or one for each of its columns. */
interface WorkedExampleRow {
  label: string;
  values: ReadonlyArray<number>;
  /** The line the example works towards, drawn stronger. */
  total?: boolean;
}

export interface WorkedExampleCard {
  id: string;
  title: string;
  /** The result in one line, shown while the example is closed. */
  result: string;
  setup: string;
  /** The value columns' headings, for an example that compares two. */
  columns?: readonly [string, string];
  rows: ReadonlyArray<WorkedExampleRow>;
  notes: ReadonlyArray<string>;
  sources: ReadonlyArray<{ label: string; href: string }>;
}

const EMPLOYER_RATES = {
  label: "2026 to 2027 rates for employers",
  href: "https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2026-to-2027",
};
const INCOME_TAX_RATES = {
  label: "Income Tax rates",
  href: "https://www.gov.uk/income-tax-rates",
};

const format = (fractionDigits: 0 | 2) =>
  new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
const WHOLE = format(0);
const PENCE = format(2);

/**
 * UK amounts, always in pounds: with pence when `pence` says so, or when there are some ("£714",
 * "£1,668.35"). Not `Money` from `@repo/ui`: sharing it with this page moves it to a chunk of its
 * own, which puts the area pages over their first-load weight.
 */
export const pounds = (value: number, pence = !Number.isInteger(value)): string =>
  (pence ? PENCE : WHOLE).format(value);

const LONG_DATE = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });

/** "2028-01-31" as "31 January 2028". */
const longDate = (isoDate: string) => LONG_DATE.format(new Date(isoDate));

/**
 * The words round `WORKED_EXAMPLES`. Every amount and rate is read from that data, which the
 * engine's own tests hold to what Flump works out, so none is typed here.
 */
export function workedExampleCards(): Array<WorkedExampleCard> {
  const { payRise, sideBusiness, landlord, childBenefit, retirement, scotland } = WORKED_EXAMPLES;
  const year = WORKED_EXAMPLES_TAX_YEAR;
  // "2026 to 2027 tax year" in a sentence, "2026/27" in a table (copy guide 4.3).
  const yearInWords = `${year.slice(0, 4)} to 20${year.slice(-2)} tax year`;
  return [
    {
      id: "pay-rise",
      title: "A pay rise with a student loan",
      result: `${pounds(payRise.figures.extraPay)} more pay is ${pounds(payRise.figures.kept)} more take-home pay a year`,
      setup: `Priya lives in England and repays a Plan 2 student loan. Priya's pay goes from ${pounds(payRise.input.salaryBefore)} to ${pounds(payRise.input.salaryAfter)} a year, with nothing paid into a pension.`,
      rows: [
        { label: "Extra pay", values: [payRise.figures.extraPay] },
        {
          label: `Income Tax at ${payRise.rates.incomeTaxPercent}%`,
          values: [-payRise.figures.incomeTax],
        },
        {
          label: `National Insurance at ${payRise.rates.nationalInsurancePercent}%`,
          values: [-payRise.figures.nationalInsurance],
        },
        {
          label: `Student loan at ${payRise.rates.studentLoanPercent}%`,
          values: [-payRise.figures.studentLoan],
        },
        { label: "Extra take-home pay", values: [payRise.figures.kept], total: true },
      ],
      notes: [
        "Priya already earns more than the amount where each of the three starts, so each one applies to all the extra pay.",
      ],
      sources: [EMPLOYER_RATES],
    },
    {
      id: "job-and-business",
      title: "A job with a small business beside it",
      result: `${pounds(sideBusiness.figures.profit)} profit means a tax bill of ${pounds(sideBusiness.figures.bill)}`,
      setup: `Tom lives in England and earns ${pounds(sideBusiness.input.salary)} from a job. A small business brings in ${pounds(sideBusiness.input.income)}, with ${pounds(sideBusiness.input.costs)} of costs.`,
      rows: [
        { label: "Business income", values: [sideBusiness.input.income] },
        { label: "Costs", values: [-sideBusiness.input.costs] },
        { label: "Profit", values: [sideBusiness.figures.profit] },
        {
          label: `Income Tax on the profit at ${sideBusiness.rates.incomeTaxPercent}%`,
          values: [sideBusiness.figures.incomeTax],
        },
        { label: "Class 4 National Insurance", values: [sideBusiness.figures.class4] },
        {
          label: `Self Assessment bill for ${year}`,
          values: [sideBusiness.figures.bill],
          total: true,
        },
      ],
      notes: [
        "The job has already used the tax-free Personal Allowance, so all the profit is taxed.",
        `Class 4 National Insurance starts at ${pounds(sideBusiness.rates.class4StartsAt)} of profit, so none is due.`,
        `If this is Tom's first bill, ${pounds(sideBusiness.figures.januaryPayment)} is due by ${longDate(sideBusiness.figures.januaryDate)}. That is the bill plus ${pounds(sideBusiness.figures.paymentOnAccount)} towards the next one. Another ${pounds(sideBusiness.figures.julyPayment)} is due by ${longDate(sideBusiness.figures.julyDate)}.`,
      ],
      sources: [
        {
          label: "Self-employed National Insurance rates",
          href: "https://www.gov.uk/self-employed-national-insurance-rates",
        },
        {
          label: "Payments on account",
          href: "https://www.gov.uk/understand-self-assessment-bill/payments-on-account",
        },
      ],
    },
    {
      id: "landlord",
      title: "A landlord with a mortgage",
      result: `${pounds(landlord.input.rent)} of rent leaves ${pounds(landlord.figures.leftOver)} after costs, interest and tax`,
      setup: `Sana lives in England and earns ${pounds(landlord.input.salary)} from a job. A flat Sana lets out brings in ${pounds(landlord.input.rent)} a year, with ${pounds(landlord.input.costs)} of costs and ${pounds(landlord.input.mortgageInterest)} of mortgage interest.`,
      rows: [
        { label: "Taxed profit: rent less costs", values: [landlord.figures.taxedProfit] },
        {
          label: `Tax on ${pounds(landlord.figures.profitAtBasicRate)} at ${landlord.rates.basicPercent}%`,
          values: [landlord.figures.taxAtBasicRate],
        },
        {
          label: `Tax on ${pounds(landlord.figures.profitAtHigherRate)} at ${landlord.rates.higherPercent}%`,
          values: [landlord.figures.taxAtHigherRate],
        },
        {
          label: `Tax relief: ${landlord.rates.reliefPercent}% of the interest`,
          values: [-landlord.figures.relief],
        },
        { label: "Tax on the rent", values: [landlord.figures.tax], total: true },
        {
          label: "Left after costs, interest and tax",
          values: [landlord.figures.leftOver],
          total: true,
        },
      ],
      notes: [
        `Mortgage interest does not come off the profit. In this example, ${landlord.rates.reliefPercent}% of it comes off the tax instead.`,
        "The relief is smaller when the profit or taxable income is less than the interest.",
        `The job and the rent together go over ${pounds(landlord.rates.higherRateStartsAt)}, so part of the profit is taxed at ${landlord.rates.higherPercent}%.`,
      ],
      sources: [
        {
          label: "Tax relief for residential landlords",
          href: "https://www.gov.uk/guidance/changes-to-tax-relief-for-residential-landlords-how-its-worked-out-including-case-studies",
        },
        INCOME_TAX_RATES,
      ],
    },
    {
      id: "child-benefit",
      title: "Child Benefit when one partner earns more",
      result: `${pounds(childBenefit.figures.benefit)} of Child Benefit, less a ${pounds(childBenefit.figures.charge)} tax charge`,
      setup: `Sam and Jo have two children. Sam earns ${pounds(childBenefit.input.incomeGetsPayments)} and gets the Child Benefit. Jo, Sam's partner, earns ${pounds(childBenefit.input.incomePartner)}.`,
      rows: [
        {
          label: `Child Benefit: ${pounds(childBenefit.rates.eldestWeekly)} and ${pounds(childBenefit.rates.otherWeekly)} a week for ${childBenefit.rates.weeks} weeks`,
          values: [childBenefit.figures.benefit],
        },
        {
          label: `Tax charge: ${childBenefit.figures.chargePercent}% of the Child Benefit`,
          values: [-childBenefit.figures.charge],
        },
        { label: "Left after the charge", values: [childBenefit.figures.leftOver], total: true },
      ],
      notes: [
        `The charge is 1% of the Child Benefit for every ${pounds(childBenefit.rates.chargeStep)} of income over ${pounds(childBenefit.rates.chargeStartsAt)}. It is worked out in whole pounds, rounded down. Jo pays it, as the partner with the higher income.`,
        `Child Benefit is counted by the Mondays in the tax year. The ${yearInWords} has ${childBenefit.rates.weeks}.`,
      ],
      sources: [
        {
          label: "Child Benefit tax charge",
          href: "https://www.gov.uk/child-benefit-tax-charge",
        },
        { label: "Child Benefit rates", href: "https://www.gov.uk/child-benefit/what-youll-get" },
      ],
    },
    {
      id: "retirement",
      title: `Stopping work at ${retirement.input.stopAge}`,
      result: `${pounds(retirement.before.leftOver)} a year after tax, then ${pounds(retirement.after.leftOver)} once the State Pension starts`,
      setup: `Helen lives in England, stops work at ${retirement.input.stopAge} and takes ${pounds(retirement.input.fromPension)} a year from a pension. Helen's State Pension age is ${retirement.input.statePensionAge}, and this example uses the full new State Pension.`,
      columns: [
        `Age ${retirement.input.stopAge} to ${retirement.input.statePensionAge - 1}`,
        `From ${retirement.input.statePensionAge}`,
      ],
      rows: [
        {
          label: "From the pension",
          values: [retirement.input.fromPension, retirement.input.fromPension],
        },
        {
          label: "State Pension",
          values: [retirement.before.statePension, retirement.after.statePension],
        },
        {
          label: `Tax-free part: ${retirement.rates.taxFreePercent}% of the pension money`,
          values: [retirement.before.taxFree, retirement.after.taxFree],
        },
        { label: "Taxed income", values: [retirement.before.taxed, retirement.after.taxed] },
        {
          label: `Income Tax at ${retirement.rates.incomeTaxPercent}%`,
          values: [-retirement.before.incomeTax, -retirement.after.incomeTax],
        },
        {
          label: "Left after tax",
          values: [retirement.before.leftOver, retirement.after.leftOver],
          total: true,
        },
      ],
      notes: [
        "This example takes a quarter of each withdrawal tax-free. Taking the tax-free part in one go is taxed differently.",
        `Both columns use the rates for the ${yearInWords}. Income Tax starts after the tax-free Personal Allowance.`,
        "This shows the tax for one year in each period. It does not show how long the pension money lasts.",
      ],
      sources: [
        { label: "Tax-free pension money", href: "https://www.gov.uk/tax-on-pension/tax-free" },
        {
          label: "The new State Pension",
          href: "https://www.gov.uk/new-state-pension/what-youll-get",
        },
      ],
    },
    {
      id: "england-and-scotland",
      title: "The same pay in England and Scotland",
      result: `${pounds(scotland.input.salary)} is ${pounds(scotland.england.takeHome)} take-home pay in England and ${pounds(scotland.scotland.takeHome)} in Scotland`,
      setup: `Two people each earn ${pounds(scotland.input.salary)} a year, with no student loan and nothing paid into a pension. One lives in England and one in Scotland.`,
      columns: ["England", "Scotland"],
      rows: [
        { label: "Pay", values: [scotland.input.salary, scotland.input.salary] },
        {
          label: "Income Tax",
          values: [-scotland.england.incomeTax, -scotland.scotland.incomeTax],
        },
        {
          label: "National Insurance",
          values: [-scotland.england.nationalInsurance, -scotland.scotland.nationalInsurance],
        },
        {
          label: "Take-home pay",
          values: [scotland.england.takeHome, scotland.scotland.takeHome],
          total: true,
        },
      ],
      notes: [
        "Scotland sets its own Income Tax rates on pay. National Insurance is the same in both.",
      ],
      sources: [
        EMPLOYER_RATES,
        {
          label: "Income Tax in Scotland",
          href: "https://www.gov.uk/scottish-income-tax",
        },
      ],
    },
  ];
}
