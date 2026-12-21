import { describe, expect, it } from "vite-plus/test";
import { calculateUKTax } from "./tax-calculator.js";
import type { TaxRecordFields } from "./tax-calculator.js";
import { calculateClass1AtMainRate, calculateClass4AnnualMaximum } from "./uk-tax-year.js";

/**
 * The annual maximum for Class 4 National Insurance when the person also pays Class 1 on a salary:
 * the Social Security (Contributions) Regulations 2001, reg 100, read 2026-12-03 at
 * https://www.legislation.gov.uk/uksi/2001/1004/regulation/100 (from 6 April 2024, as amended by
 * SI 2024/377 and the National Insurance Contributions (Reduction in Rates) Act 2024) and
 * https://www.legislation.gov.uk/uksi/2001/1004/regulation/100/2023-04-06 (to 5 April 2024, with
 * Class 2). HMRC's worked examples: NIM24186, NIM24187 and NIM24188 (2012/13 rates).
 *
 * From 2024/25 (no Class 2):
 * - Step 1: upper profits limit (UPL) less lower profits limit (LPL).
 * - Step 2: Step 1 x the main Class 4 rate (6%).
 * - Step 4: Step 2 less the Class 1 paid at the main primary rate.
 *   Case 1: positive and more than (Class 1 at the main rate + Class 4 at the main rate): Step 4 is
 *   the maximum. Case 2: positive, not more: Steps 5 to 9 apply. Case 3: negative: nil, Steps 5 to 9.
 * - Step 5: Step 4 x 100/6. Step 6: lesser of UPL and profits, less LPL.
 * - Step 7: Step 6 less Step 5, not below nil. Step 8: Step 7 x 2%. Step 9: profits above UPL x 2%.
 * - Maximum (Cases 2 and 3): Step 4 + Step 8 + Step 9.
 * To 2023/24, Step 3 adds 53 weeks of Class 2 to Step 2, and Step 4 and Case 1 count the Class 2 paid.
 *
 * 2025/26 and 2026/27 limits: LPL 12,570, UPL 50,270, Class 4 6% and 2%; Class 1 primary
 * threshold 12,570, upper earnings limit 50,270, main rate 8%. Step 1 = 37,700; Step 2 = 2,262.
 */

describe("calculateClass4AnnualMaximum against HMRC's worked examples (2012/13 rates)", () => {
  // 2012/13: LPL 7,605, UPL 42,475, Class 4 9% and 2%, Class 2 2.65 a week: 52 weeks paid 137.80,
  // Step 3 adds 53 weeks, 140.45.
  const y2012 = {
    lowerProfitsLimit: 7605,
    upperProfitsLimit: 42_475,
    mainRate: 0.09,
    upperRate: 0.02,
    class2Paid: 137.8,
    class2For53Weeks: 140.45,
  };

  it("NIM24186, Case 1: 18,000 profits, 900 Class 1; the maximum is Step 4, 2,240.95", () => {
    // Step 1 34,870; Step 2 3,138.30; Step 3 3,278.75; Step 4 3,278.75 - (137.80 + 900) = 2,240.95,
    // more than 900 + 137.80 + (18,000 - 7,605) x 9% (935.55) = 1,973.35, so Case 1.
    const r = calculateClass4AnnualMaximum({ ...y2012, profits: 18_000, class1AtMainRate: 900 });
    expect(r.maximum).toBe(2240.95);
    expect(r.case).toBe(1);
  });

  it("NIM24187, Case 2 under the UPL: 30,000 profits, 2,500 Class 1; maximum 946.42", () => {
    // Step 4 3,278.75 - 2,637.80 = 640.95; Step 5 640.95 x 100/9 = 7,121.67; Step 6 22,395;
    // Step 7 15,273.33; Step 8 305.47; Step 9 nil. 640.95 + 305.47 = 946.42.
    const r = calculateClass4AnnualMaximum({ ...y2012, profits: 30_000, class1AtMainRate: 2500 });
    expect(r.maximum).toBe(946.42);
    expect(r.case).toBe(2);
  });

  it("NIM24188, Case 2 over the UPL: 70,000 profits, 3,000 Class 1; maximum 1,357.53", () => {
    // Step 4 140.95; Step 5 1,566.11; Step 6 34,870; Step 7 33,303.89; Step 8 666.08;
    // Step 9 (70,000 - 42,475) x 2% = 550.50. 140.95 + 666.08 + 550.50 = 1,357.53.
    const r = calculateClass4AnnualMaximum({ ...y2012, profits: 70_000, class1AtMainRate: 3000 });
    expect(r.maximum).toBe(1357.53);
    expect(r.case).toBe(2);
  });
});

describe("calculateClass4AnnualMaximum: the Cases on their edges", () => {
  // Made-up limits with rates exact in binary, so equality is exact: LPL 0, UPL 1,000, main rate
  // 50%, upper rate 25%. Step 2 = 500.
  const toy = { lowerProfitsLimit: 0, upperProfitsLimit: 1000, mainRate: 0.5, upperRate: 0.25 };

  it("Step 4 equal to the aggregate is Case 2, not Case 1 (it must exceed it)", () => {
    // Class 1 100; profits 600, Class 4 at the main rate 300. Step 4: 500 - 100 = 400 = 100 + 300.
    // Steps 5 to 9: Step 5 800, Step 6 600, Step 7 0. Maximum 400.
    const r = calculateClass4AnnualMaximum({ ...toy, profits: 600, class1AtMainRate: 100 });
    expect(r.case).toBe(2);
    expect(r.maximum).toBe(400);
  });

  it("counts the Class 2 paid on both sides of Case 1 (to 2023/24)", () => {
    // Class 1 100, Class 2 paid 50, 53 weeks 60. Step 3: 560; Step 4: 560 - 150 = 410.
    // Aggregate: 100 + 50 + 300 = 450, so not Case 1. Maximum 410 + 0 + 0.
    const r = calculateClass4AnnualMaximum({
      ...toy,
      profits: 600,
      class1AtMainRate: 100,
      class2Paid: 50,
      class2For53Weeks: 60,
    });
    expect(r.case).toBe(2);
    expect(r.maximum).toBe(410);
  });

  it("negative Step 4 is Case 3, treated as nil", () => {
    // Class 1 600: Step 4 = -100, nil. Profits 1,200: Step 6 1,000; Step 7 1,000; Step 8 250;
    // Step 9 200 x 25% = 50. Maximum 300.
    const r = calculateClass4AnnualMaximum({ ...toy, profits: 1200, class1AtMainRate: 600 });
    expect(r.case).toBe(3);
    expect(r.maximum).toBe(300);
  });

  it("profits under the LPL add no Class 4 to the Case 1 aggregate", () => {
    // LPL 200 here. Profits 100: Class 4 at the main rate is nil, not (100 - 200) x 50% = -50.
    // Step 2: 800 x 50% = 400. Class 1 210: Step 4 190, not more than 210 + 0: Case 2.
    // (With -50 counted it would be more than 160, Case 1.) Step 6 nil, so the maximum is 190.
    const r = calculateClass4AnnualMaximum({
      ...toy,
      lowerProfitsLimit: 200,
      profits: 100,
      class1AtMainRate: 210,
    });
    expect(r.case).toBe(2);
    expect(r.maximum).toBe(190);
  });
});

describe("calculateClass1AtMainRate", () => {
  const rules = { primaryThreshold: 12_570, upperEarningsLimit: 50_270, mainRate: 0.08 };
  it("is the main rate on pay between the primary threshold and the UEL only", () => {
    // (30,000 - 12,570) x 8% = 1,394.40; above the UEL the 2% part is not counted.
    expect(calculateClass1AtMainRate(30_000, rules)).toBe(1394.4);
    expect(calculateClass1AtMainRate(60_000, rules)).toBe(3016);
    expect(calculateClass1AtMainRate(12_570, rules)).toBe(0);
  });
});

let n = 0;
const records = (taxYear: string, income: number, costs: number): Array<TaxRecordFields> => {
  const start = taxYear.slice(0, 4);
  const end = String(Number(start) + 1);
  const rec = (category: string, amount: number, type: TaxRecordFields["type"]) => ({
    id: `c4-${++n}`,
    type,
    source: "self-employed" as const,
    category,
    name: category,
    amount,
    frequency: "annual" as const,
    date: `${start}-04-06`,
    endDate: `${end}-04-05`,
    notes: null,
  });
  // Costs over the 1,000 trading allowance, so the profit is income less costs.
  return [rec("self_employed_income", income, "income"), rec("office_costs", costs, "expense")];
};
const profit = (taxYear: string, p: number) => records(taxYear, p + 2000, 2000);
const paye = (
  taxYear: string,
  category: string,
  amount: number,
  type: TaxRecordFields["type"],
) => ({
  id: `c4-${++n}`,
  type,
  source: "paye" as const,
  category,
  name: category,
  amount,
  frequency: "annual" as const,
  date: `${taxYear.slice(0, 4)}-04-06`,
  endDate: `${Number(taxYear.slice(0, 4)) + 1}-04-05`,
  notes: null,
});

describe("Self Assessment estimate applies the Class 4 annual maximum (2025/26)", () => {
  const Y = "2025/26";

  it("60,000 salary and 40,000 profit: Class 4 is 548.60, not 1,645.80", () => {
    // Class 1 at 8%: 37,700 x 8% = 3,016. Step 4: 2,262 - 3,016 < 0, Case 3, nil.
    // Step 6: 40,000 - 12,570 = 27,430; Step 7: 27,430; Step 8: 548.60; Step 9: nil.
    // Without the maximum: 27,430 x 6% = 1,645.80.
    const r = calculateUKTax(Y, profit(Y, 40_000), 60_000, 100);
    expect(r.class4BeforeAnnualMaximum).toBe(1645.8);
    expect(r.class1AssumedAtMainRate).toBe(3016);
    expect(r.seClass4NIDue).toBe(548.6);
    expect(r.class4AnnualMaximumApplied).toBe(true);
    expect(r.totalNIDue).toBe(548.6);
    // Income Tax on the profit: all 40,000 at 40% on top of a 60,000 salary, with the allowance
    // tapered by (100,000 - 100,000) / 2 = 0: 16,000. Bill 16,000 + 548.60.
    expect(r.netAdditionalTaxToPay).toBe(16_548.6);
  });

  it("the decider's case, 40,000 income with the trading allowance: 528.60, not 1,585.80", () => {
    // Profit 40,000 - 1,000 = 39,000. Step 6: 26,430; Step 8: 528.60. Before: 26,430 x 6% = 1,585.80.
    const start = "2025";
    const r = calculateUKTax(
      Y,
      [
        {
          id: "c4-decider",
          type: "income",
          source: "self-employed",
          category: "self_employed_income",
          name: "Income",
          amount: 40_000,
          frequency: "annual",
          date: `${start}-04-06`,
          endDate: "2026-04-05",
          notes: null,
        },
      ],
      60_000,
      100,
    );
    expect(r.class4BeforeAnnualMaximum).toBe(1585.8);
    expect(r.seClass4NIDue).toBe(528.6);
  });

  it("does not bite under the limits: 20,000 salary and 20,000 profit stay at 445.80", () => {
    // Class 1 at 8%: 7,430 x 8% = 594.40. Step 4: 2,262 - 594.40 = 1,667.60, more than
    // 594.40 + 7,430 x 6% (445.80) = 1,040.20: Case 1, maximum 1,667.60. Class 4 445.80 is under it.
    const r = calculateUKTax(Y, profit(Y, 20_000), 20_000, 100);
    expect(r.seClass4NIDue).toBe(445.8);
    expect(r.class4BeforeAnnualMaximum).toBe(445.8);
    expect(r.class4AnnualMaximumApplied).toBe(false);
  });

  it("salary alone fills the main band: 55,000 salary, 20,000 profit pays 2% only, 148.60", () => {
    // Class 1 at 8%: 3,016 (capped at the UEL). Step 4 < 0, nil. Step 6: 7,430; Step 8: 148.60.
    const r = calculateUKTax(Y, profit(Y, 20_000), 55_000, 100);
    expect(r.class4BeforeAnnualMaximum).toBe(445.8);
    expect(r.seClass4NIDue).toBe(148.6);
  });

  it("Case 2: 30,000 salary and 30,000 profit pays 927.00, not 1,045.80", () => {
    // Class 1: 17,430 x 8% = 1,394.40. Step 4: 2,262 - 1,394.40 = 867.60, not more than
    // 1,394.40 + 1,045.80 = 2,440.20: Case 2. Step 5: 867.60 x 100/6 = 14,460. Step 6: 17,430.
    // Step 7: 2,970; Step 8: 59.40; Step 9 nil. 867.60 + 59.40 = 927.00.
    const r = calculateUKTax(Y, profit(Y, 30_000), 30_000, 100);
    expect(r.class4BeforeAnnualMaximum).toBe(1045.8);
    expect(r.seClass4NIDue).toBe(927);
  });

  it("profits above the UPL: 60,000 salary and 70,000 profit pays 1,148.60, not 2,656.60", () => {
    // Step 4 nil. Step 6: 50,270 - 12,570 = 37,700; Step 8: 754. Step 9: 19,730 x 2% = 394.60.
    // Before: 2,262 + 394.60 = 2,656.60.
    const r = calculateUKTax(Y, profit(Y, 70_000), 60_000, 100);
    expect(r.class4BeforeAnnualMaximum).toBe(2656.6);
    expect(r.seClass4NIDue).toBe(1148.6);
  });

  it("no salary: the maximum does not apply and Class 4 is unchanged", () => {
    const r = calculateUKTax(Y, profit(Y, 40_000), 0, 100);
    expect(r.class1AssumedAtMainRate).toBe(0);
    expect(r.seClass4NIDue).toBe(1645.8);
    expect(r.class4AnnualMaximumApplied).toBe(false);
  });

  it("a Scottish taxpayer's NI is the same: 60,000 salary and 40,000 profit, 548.60", () => {
    // NI has UK-wide rates; Scottish Income Tax bands do not touch Class 1 or Class 4.
    const r = calculateUKTax(Y, profit(Y, 40_000), 60_000, 100, { region: "SCOTLAND" });
    expect(r.class1AssumedAtMainRate).toBe(3016);
    expect(r.seClass4NIDue).toBe(548.6);
  });

  it("a net-pay pension lowers the pay Income Tax is on, not Class 1: 35,000 salary, 1,750 pension", () => {
    // Class 1 pay stays 35,000: 22,430 x 8% = 1,794.40. Step 4: 2,262 - 1,794.40 = 467.60, not
    // more than 1,794.40 + 13,430 x 6% (805.80): Case 2. Step 5: 467.60 x 100/6 = 7,793.33;
    // Step 6: 26,000 - 12,570 = 13,430; Step 7: 5,636.67; Step 8: 112.73. 467.60 + 112.73 = 580.33.
    // (On the pay after the pension, 33,250, Class 1 would be 1,654.40 and Class 4 673.67.)
    // Income Tax: the pension takes taxable pay to 33,250, leaving 37,700 - 20,680 = 17,020 of
    // the basic rate band: 17,020 x 20% + 8,980 x 40% = 3,404 + 3,592 = 6,996.
    const r = calculateUKTax(
      Y,
      [...profit(Y, 26_000), paye(Y, "paye_pension", 1750, "expense")],
      35_000,
      100,
    );
    expect(r.class1AssumedAtMainRate).toBe(1794.4);
    expect(r.seClass4NIDue).toBe(580.33);
    expect(r.seTaxDue).toBe(6996);
    expect(r.netAdditionalTaxToPay).toBe(7576.33);
  });

  it("benefits in kind carry no employee Class 1: 30,000 salary, 5,000 benefits, 30,000 profit", () => {
    // Class 1 pay 30,000, not 35,000: 17,430 x 8% = 1,394.40, as with no benefits. Class 4 927.00,
    // the same as the 30,000 salary case above.
    const r = calculateUKTax(
      Y,
      [...profit(Y, 30_000), paye(Y, "paye_benefit", 5000, "income")],
      30_000,
      100,
    );
    expect(r.class1AssumedAtMainRate).toBe(1394.4);
    expect(r.seClass4NIDue).toBe(927);
  });
});

describe("Self Assessment estimate applies the Class 4 annual maximum (2023/24, with Class 2)", () => {
  // 2023/24 in the engine: Class 1 main rate 11.5% (its whole-year approximation of 12% then 10%),
  // PT 12,570, UEL 50,270; Class 4 9% and 2%; Class 2 3.45 a week. Step 2: 37,700 x 9% = 3,393;
  // Step 3: 3,393 + 53 x 3.45 (182.85) = 3,575.85. Class 2 assumed paid for 52 weeks: 179.40.
  const Y = "2023/24";

  it("60,000 salary and 40,000 profit: 548.60, not 2,468.70", () => {
    // Class 1: 37,700 x 11.5% = 4,335.50. Step 4: 3,575.85 - (179.40 + 4,335.50) < 0, nil.
    // Step 6: 27,430; Step 8: 548.60. Before: 27,430 x 9% = 2,468.70.
    const r = calculateUKTax(Y, profit(Y, 40_000), 60_000, 100);
    expect(r.class4BeforeAnnualMaximum).toBe(2468.7);
    expect(r.seClass4NIDue).toBe(548.6);
  });

  it("Case 2: 30,000 salary and 30,000 profit pays 1,431.27, not 1,568.70", () => {
    // Class 1: 17,430 x 11.5% = 2,004.45. Step 4: 3,575.85 - (179.40 + 2,004.45) = 1,392.00, not
    // more than 2,004.45 + 179.40 + 1,568.70 = 3,752.55: Case 2. Step 5: 1,392 x 100/9 =
    // 15,466.67; Step 6: 17,430; Step 7: 1,963.33; Step 8: 39.27. 1,392 + 39.27 = 1,431.27.
    const r = calculateUKTax(Y, profit(Y, 30_000), 30_000, 100);
    expect(r.class4BeforeAnnualMaximum).toBe(1568.7);
    expect(r.seClass4NIDue).toBe(1431.27);
  });
});

describe("Class 4 annual maximum: the pension method decides the Class 1 pay (2026/27)", () => {
  // 2026/27 (uk-tax-year.ts): Class 1 PT 12,570, UEL 50,270, main rate 8%; Class 4 LPL 12,570,
  // UPL 50,270, 6% and 2%, no Class 2. Step 1 = 37,700; Step 2 = 2,262. Income Tax: allowance
  // 12,570, basic rate band 37,700 (to 50,270), 20% and 40%.
  // The same person both ways: 35,000 saved salary (before any sacrifice), 5,000 logged as
  // employee pension, 40,000 profit. Class 4 before the maximum: 27,430 x 6% = 1,645.80.
  // Income Tax is the same both ways: either method takes taxable pay to 30,000, which uses
  // 17,430 of the basic band; the profit takes the other 20,270 at 20% and 19,730 at 40%:
  // 4,054 + 7,892 = 11,946.
  const Y = "2026/27";
  const withPension = () => [...profit(Y, 40_000), paye(Y, "paye_pension", 5000, "expense")];

  it("salary sacrifice: Class 1 pay is 30,000, so Class 4 is 1,127.00", () => {
    // The 5,000 sacrificed is not pay: Class 1 pay 35,000 - 5,000 = 30,000.
    // Class 1 at 8%: (30,000 - 12,570) = 17,430 x 8% = 1,394.40.
    // Step 4: 2,262 - 1,394.40 = 867.60, not more than 1,394.40 + 1,645.80 = 3,040.20: Case 2.
    // Step 5: 867.60 x 100/6 = 14,460. Step 6: 40,000 - 12,570 = 27,430. Step 7: 12,970.
    // Step 8: 12,970 x 2% = 259.40. Step 9: nil. Maximum 867.60 + 259.40 = 1,127.00.
    const r = calculateUKTax(Y, withPension(), 35_000, 100, { isSalarySacrifice: true });
    expect(r.class1AssumedAtMainRate).toBe(1394.4);
    expect(r.class4BeforeAnnualMaximum).toBe(1645.8);
    expect(r.seClass4NIDue).toBe(1127);
    expect(r.class4AnnualMaximumApplied).toBe(true);
    expect(r.effectivePayeSalary).toBe(30_000);
    expect(r.seTaxDue).toBe(11_946);
    // 11,946 + 1,127 = 13,073.
    expect(r.netAdditionalTaxToPay).toBe(13_073);
  });

  it("net pay, the same figures: Class 1 pay stays 35,000, so Class 4 is 860.33", () => {
    // A net-pay pension is paid out of pay: Class 1 pay 35,000.
    // Class 1 at 8%: (35,000 - 12,570) = 22,430 x 8% = 1,794.40.
    // Step 4: 2,262 - 1,794.40 = 467.60, Case 2. Step 5: 467.60 x 100/6 = 7,793.33.
    // Step 6: 27,430. Step 7: 27,430 - 7,793.33 = 19,636.67. Step 8: x 2% = 392.73. Step 9 nil.
    // Maximum 467.60 + 392.73 = 860.33.
    const r = calculateUKTax(Y, withPension(), 35_000, 100, { isSalarySacrifice: false });
    expect(r.class1AssumedAtMainRate).toBe(1794.4);
    expect(r.seClass4NIDue).toBe(860.33);
    expect(r.effectivePayeSalary).toBe(30_000);
    expect(r.seTaxDue).toBe(11_946);
    // 11,946 + 860.33 = 12,806.33.
    expect(r.netAdditionalTaxToPay).toBe(12_806.33);
  });

  it("with the method left out, a pension record is net pay (860.33)", () => {
    const r = calculateUKTax(Y, withPension(), 35_000, 100);
    expect(r.class1AssumedAtMainRate).toBe(1794.4);
    expect(r.seClass4NIDue).toBe(860.33);
  });

  it("salary sacrifice with no pension record leaves Class 1 pay at the salary", () => {
    // Nothing logged as sacrificed: Class 1 pay 35,000, Class 1 1,794.40, as net pay.
    const r = calculateUKTax(Y, profit(Y, 40_000), 35_000, 100, { isSalarySacrifice: true });
    expect(r.class1AssumedAtMainRate).toBe(1794.4);
  });

  it("salary sacrifice with benefits: both come off Class 1 pay", () => {
    // 35,000 salary, 2,000 benefits (taxable, no Class 1), 5,000 sacrificed.
    // Class 1 pay: 35,000 + 2,000 - 2,000 - 5,000 = 30,000; Class 1 1,394.40; Class 4 1,127.00.
    const r = calculateUKTax(
      Y,
      [...withPension(), paye(Y, "paye_benefit", 2000, "income")],
      35_000,
      100,
      { isSalarySacrifice: true },
    );
    expect(r.class1AssumedAtMainRate).toBe(1394.4);
    expect(r.seClass4NIDue).toBe(1127);
  });

  it("a sacrifice that takes pay under the primary threshold leaves no Class 1", () => {
    // 15,000 salary, 5,000 sacrificed: Class 1 pay 10,000, under the 12,570 PT, so Class 1 nil.
    // Step 4: 2,262, more than 0 + 1,645.80: Case 1, maximum 2,262, so Class 4 stays 1,645.80.
    // (As net pay: Class 1 pay 15,000, 2,430 x 8% = 194.40.)
    const r = calculateUKTax(
      Y,
      [...profit(Y, 40_000), paye(Y, "paye_pension", 5000, "expense")],
      15_000,
      100,
      { isSalarySacrifice: true },
    );
    expect(r.class1AssumedAtMainRate).toBe(0);
    expect(r.seClass4NIDue).toBe(1645.8);
    expect(r.class4AnnualMaximumApplied).toBe(false);
  });
});
