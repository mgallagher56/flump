// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { ufplsTaxFreePart, retirementYearIncomeTax } from "./retirement-tax.js";
import { calculateSection24Tax } from "./section24.js";
import { calculateUKTax } from "./tax-calculator.js";
import type { TaxRecordFields } from "./tax-calculator.js";
import {
  calculateChildBenefitAnnual,
  calculateCoupleHicbc,
  childBenefitWeeksInTaxYear,
} from "./uk-hicbc.js";
import { computeUkTakeHome } from "./uk-take-home.js";
import { getUkStatePensionRules, getUkTaxYearRules, roundPence } from "./uk-tax-year.js";
import { whatIfGrossChange } from "./uk-what-if.js";
import { WORKED_EXAMPLES, WORKED_EXAMPLES_TAX_YEAR } from "./worked-examples.js";

/**
 * The engine side of the "How we check our figures" page. `worked-examples.ts` holds each figure
 * with its working from the published rates; here the engine must give every one of them.
 */
const taxYear = WORKED_EXAMPLES_TAX_YEAR;
const region = "ENGLAND_NI_WALES";
const rules = getUkTaxYearRules(taxYear);
/** A self-employed record for the whole year. */
const businessRecord = (
  type: TaxRecordFields["type"],
  category: string,
  amount: number,
): TaxRecordFields => ({
  id: category,
  type,
  source: "self-employed",
  category,
  name: category,
  amount,
  frequency: "annual",
  date: "2026-06-06",
  endDate: null,
  notes: null,
});
const percent = (rate: number) => roundPence(rate * 100);

describe("worked examples: the engine gives every published figure", () => {
  it("a pay rise with a Plan 2 student loan", () => {
    const { input, rates, figures } = WORKED_EXAMPLES.payRise;
    const extraPay = input.salaryAfter - input.salaryBefore;
    const change = whatIfGrossChange(
      { taxYear, region, salary: input.salaryBefore, studentLoans: ["plan2"] },
      extraPay,
    );
    expect({
      extraPay,
      incomeTax: change.components.incomeTax,
      nationalInsurance: change.components.nationalInsurance,
      studentLoan: change.components.studentLoan,
      kept: change.deltaTakeHome,
    }).toEqual(figures);
    expect({
      incomeTaxPercent: percent(rules.ewni.basicRate),
      nationalInsurancePercent: percent(rules.ni.class1.mainRate),
      studentLoanPercent: percent(rules.studentLoans.plans.plan2.rate),
    }).toEqual(rates);
  });

  it("a job with a small business beside it", () => {
    const { input, rates, figures } = WORKED_EXAMPLES.sideBusiness;
    const tax = calculateUKTax(
      taxYear,
      [
        businessRecord("income", "self_employed_income", input.income),
        businessRecord("expense", "office_costs", input.costs),
      ],
      input.salary,
      100,
    );
    const { january, july } = tax.payments;
    if (!january || !july) {
      throw new Error("No payments worked out");
    }
    expect({
      profit: tax.seProfit,
      incomeTax: tax.seTaxDue,
      class4: tax.seClass4NIDue,
      bill: tax.netAdditionalTaxToPay,
      paymentOnAccount: tax.payments.paymentOnAccount,
      januaryPayment: january.amount,
      julyPayment: july.amount,
    }).toEqual(figures);
    // The page says when: 31 January and 31 July after the tax year ends.
    expect([january.date, july.date]).toEqual(["2028-01-31", "2028-07-31"]);
    expect({
      incomeTaxPercent: percent(rules.ewni.basicRate),
      class4StartsAt: rules.ni.class4.lowerProfitsLimit,
    }).toEqual(rates);
  });

  it("a landlord with a mortgage", () => {
    const { input, rates, figures } = WORKED_EXAMPLES.landlord;
    const landlord = (rent: number) =>
      calculateSection24Tax({
        grossRentalIncomeGbp: rent,
        allowableExpensesGbp: input.costs,
        mortgageInterestGbp: input.mortgageInterest,
        otherTaxableIncomeGbp: input.salary,
        taxYear,
      });
    const tax = landlord(input.rent);
    // Rent that stops where the 40% rate starts gives the part of the tax charged at 20%.
    const atBasic = landlord(input.costs + rules.ewni.higherRateThreshold - input.salary);
    expect({
      taxedProfit: tax.taxableRentalProfitGbp,
      profitAtBasicRate: atBasic.taxableRentalProfitGbp,
      taxAtBasicRate: atBasic.grossTaxOnProperty,
      profitAtHigherRate: tax.taxableRentalProfitGbp - atBasic.taxableRentalProfitGbp,
      taxAtHigherRate: roundPence(tax.grossTaxOnProperty - atBasic.grossTaxOnProperty),
      taxBeforeRelief: tax.grossTaxOnProperty,
      relief: tax.financeCredit,
      tax: tax.finalTaxDue,
      leftOver: tax.netRentalIncomeAfterTax,
    }).toEqual(figures);
    expect({
      basicPercent: percent(rules.ewni.basicRate),
      higherPercent: percent(rules.ewni.higherRate),
      higherRateStartsAt: rules.ewni.higherRateThreshold,
      reliefPercent: percent(tax.financeCredit / input.mortgageInterest),
    }).toEqual(rates);
  });

  it("the Child Benefit charge for a couple", () => {
    const { input, rates, figures } = WORKED_EXAMPLES.childBenefit;
    const couple = calculateCoupleHicbc(
      {
        adjustedNetIncome: { a: input.incomeGetsPayments, b: input.incomePartner },
        claimant: "a",
        children: input.children,
      },
      rules,
    );
    if (!couple) {
      throw new Error("No Child Benefit charge worked out");
    }
    expect({
      benefit: couple.childBenefitAnnual,
      chargePercent: couple.chargePercent,
      charge: couple.charge.b,
      leftOver: couple.netChildBenefit,
    }).toEqual(figures);
    // The page says the partner with the higher income pays all of it.
    expect(couple.charge.a).toBe(0);
    expect(calculateChildBenefitAnnual(input.children, rules)).toBe(figures.benefit);
    expect({
      eldestWeekly: rules.hicbc.eldestWeekly,
      otherWeekly: rules.hicbc.otherWeekly,
      weeks: childBenefitWeeksInTaxYear(taxYear),
      chargeStartsAt: rules.hicbc.hicbcThresholdStart,
      chargeStep: rules.hicbc.hicbcStepWidth,
    }).toEqual(rates);
  });

  it("stopping work at 60, before and after the State Pension starts", () => {
    const { input, rates, before, after } = WORKED_EXAMPLES.retirement;
    const lumpSumAllowance = 268_275;
    const year = (statePension: number) => {
      const taxFree = ufplsTaxFreePart(input.fromPension, lumpSumAllowance);
      const taxablePension = input.fromPension - taxFree;
      const incomeTax = retirementYearIncomeTax({
        taxablePensionGbp: taxablePension,
        statePensionGbp: statePension,
        taxYear,
        region,
      });
      return {
        taxFree,
        statePension,
        taxed: roundPence(taxablePension + statePension),
        incomeTax,
        leftOver: roundPence(input.fromPension + statePension - incomeTax),
      };
    };
    const full = getUkStatePensionRules(taxYear).fullNewAnnual;
    expect(year(0)).toEqual(before);
    expect(year(full)).toEqual(after);
    expect({
      taxFreePercent: percent(before.taxFree / input.fromPension),
      incomeTaxPercent: percent(rules.ewni.basicRate),
      statePensionWeekly: roundPence(full / 52),
    }).toEqual(rates);
  });

  it("the same salary in England and in Scotland", () => {
    const { input, england, scotland } = WORKED_EXAMPLES.scotland;
    const pay = (place: "ENGLAND_NI_WALES" | "SCOTLAND") => {
      const { incomeTax, nationalInsurance, takeHome } = computeUkTakeHome({
        taxYear,
        region: place,
        salary: input.salary,
      });
      return { incomeTax, nationalInsurance, takeHome };
    };
    expect(pay("ENGLAND_NI_WALES")).toEqual(england);
    expect(pay("SCOTLAND")).toEqual(scotland);
  });
});
