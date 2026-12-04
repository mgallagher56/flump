import { describe, expect, it } from "vite-plus/test";
import {
  class4AnnualMaximumNote,
  class4AnnualMaximumWorking,
} from "./class4-annual-maximum-note.js";
import { calculateClass4AnnualMaximum } from "./uk-tax-year.js";

describe("class4AnnualMaximumNote", () => {
  it("states the capped Class 4, the uncapped Class 4 and the Class 1 it assumes, in whole pounds", () => {
    // Case C, 2026/27: Class 4 393.67 after the maximum, 1,045.80 before, Class 1 2,194.40.
    expect(
      class4AnnualMaximumNote({
        class4AnnualMaximumApplied: true,
        seClass4NIDue: 393.67,
        class4BeforeAnnualMaximum: 1045.8,
        class1AssumedAtMainRate: 2194.4,
      }),
    ).toBe(
      "Class 4 is £394, not £1,046, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £2,194 of Class 1 at the main rate on your salary, from one job.",
    );
  });

  it("is null when the maximum did not lower Class 4", () => {
    expect(
      class4AnnualMaximumNote({
        class4AnnualMaximumApplied: false,
        seClass4NIDue: 385.8,
        class4BeforeAnnualMaximum: 385.8,
        class1AssumedAtMainRate: 1394.4,
      }),
    ).toBeNull();
  });

  it("is null when the lowered and the full Class 4 read the same in whole pounds", () => {
    // Case (a), salary 40,000 and profit 13,700: Class 4 67.67 after the maximum, 67.80 before.
    // Both read £68, which main's Tax page wrote as "Class 4 is £68, not £68".
    expect(
      class4AnnualMaximumNote({
        class4AnnualMaximumApplied: true,
        seClass4NIDue: 67.67,
        class4BeforeAnnualMaximum: 67.8,
        class1AssumedAtMainRate: 2194.4,
      }),
    ).toBeNull();
  });

  it("shows the note when the two amounts are one pound apart as displayed", () => {
    // Salary 40,000 and profit 13,720: Class 4 68.07 after the maximum (£68), 69.00 before (£69).
    expect(
      class4AnnualMaximumNote({
        class4AnnualMaximumApplied: true,
        seClass4NIDue: 68.07,
        class4BeforeAnnualMaximum: 69,
        class1AssumedAtMainRate: 2194.4,
      }),
    ).toBe(
      "Class 4 is £68, not £69, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £2,194 of Class 1 at the main rate on your salary, from one job.",
    );
  });

  it("writes every amount in pence when asked, and compares at that precision", () => {
    // Case (b), salary 40,845 and profit 12,590: Class 4 0.40 after the maximum, 1.20 before,
    // Class 1 2,262.00. In whole pounds this read "£0, not £1"; in pence it agrees with the sum.
    expect(
      class4AnnualMaximumNote(
        {
          class4AnnualMaximumApplied: true,
          seClass4NIDue: 0.4,
          class4BeforeAnnualMaximum: 1.2,
          class1AssumedAtMainRate: 2262,
        },
        { showPence: true },
      ),
    ).toBe(
      "Class 4 is £0.40, not £1.20, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £2,262.00 of Class 1 at the main rate on your salary, from one job.",
    );
    // 67.67 against 67.80 differs in pence, so the note shows there.
    expect(
      class4AnnualMaximumNote(
        {
          class4AnnualMaximumApplied: true,
          seClass4NIDue: 67.67,
          class4BeforeAnnualMaximum: 67.8,
          class1AssumedAtMainRate: 2194.4,
        },
        { showPence: true },
      ),
    ).toBe(
      "Class 4 is £67.67, not £67.80, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes £2,194.40 of Class 1 at the main rate on your salary, from one job.",
    );
  });
});

describe("class4AnnualMaximumWorking", () => {
  // 2026/27 Class 4 limits and rates: LPL 12,570, UPL 50,270, 6% and 2%.
  const y2026 = {
    lowerProfitsLimit: 12_570,
    upperProfitsLimit: 50_270,
    mainRate: 0.06,
    upperRate: 0.02,
  };
  const applied = (profits: number, class1AtMainRate: number, extra = {}) => {
    const class4AnnualMaximum = calculateClass4AnnualMaximum({
      ...y2026,
      profits,
      class1AtMainRate,
      ...extra,
    });
    return {
      class4AnnualMaximumApplied: true,
      seClass4NIDue: class4AnnualMaximum.maximum,
      class4AnnualMaximum,
    };
  };
  // 2023/24: Class 4 9% and 2%, Class 2 3.45 a week (52 weeks 179.40, 53 weeks 182.85).
  const y2023 = { mainRate: 0.09, class2Paid: 179.4, class2For53Weeks: 182.85 };

  it("Case 2: Step Two less the Class 1, plus 2% on the profit Step Four leaves", () => {
    // Profit 30,000, Class 1 2,194.40. Step 2: 37,700 x 6% = 2,262. Step 4: 67.60. Step 5:
    // 67.60 / 6% = 1,126.67. Step 7: 17,430 - 1,126.67 = 16,303.33, at 2% = 326.07.
    // 2,262.00 - 2,194.40 + 326.07 = 393.67.
    expect(class4AnnualMaximumWorking(applied(30_000, 2194.4))).toBe(
      "The yearly maximum is £2,262.00 at 6% on the £37,700.00 between the profit limits − £2,194.40 Class 1 + £326.07 at 2% on the remaining £16,303.33 of profit = £393.67.",
    );
  });

  it("Case 2 with profit above the upper limit adds Step Nine", () => {
    // Profit 60,000, Class 1 on a 20,000 salary: 7,430 x 8% = 594.40. Step 4: 2,262 - 594.40 =
    // 1,667.60. Step 5: 1,667.60 / 6% = 27,793.33. Step 7: 37,700 - 27,793.33 = 9,906.67, at 2%
    // = 198.13. Step 9: 9,730 x 2% = 194.60. 2,262.00 - 594.40 + 198.13 + 194.60 = 2,060.33.
    expect(class4AnnualMaximumWorking(applied(60_000, 594.4))).toBe(
      "The yearly maximum is £2,262.00 at 6% on the £37,700.00 between the profit limits − £594.40 Class 1 + £198.13 at 2% on the remaining £9,906.67 of profit + £194.60 at 2% on £9,730.00 of profit above the upper limit = £2,060.33.",
    );
  });

  it("Case 3: Class 1 covers Step Two, so the maximum is 2% only", () => {
    // Profit 20,000, Class 1 3,016 (salary at the UEL). Step 4: 2,262 - 3,016 < 0, nil.
    // Step 7 is all 7,430 of profit between the limits, at 2% = 148.60.
    expect(class4AnnualMaximumWorking(applied(20_000, 3016))).toBe(
      "Class 1 of £3,016.00 covers all £2,262.00 at 6% on the £37,700.00 between the profit limits, so the yearly maximum is £148.60 at 2% on the £7,430.00 of profit between the profit limits = £148.60.",
    );
  });

  it("to 2023/24, Case 2 adds 53 weeks of Class 2 and takes away the Class 2 paid", () => {
    // Salary 40,000: Class 1 at 11.5% on 27,430 = 3,154.45. Profit 30,000.
    // Step 2: 37,700 x 9% = 3,393. Step 4: 3,393 + 182.85 - 3,154.45 - 179.40 = 242.00.
    // Step 5: 242 / 9% = 2,688.89. Step 7: 17,430 - 2,688.89 = 14,741.11, at 2% = 294.82.
    // 3,393.00 + 182.85 - 3,154.45 - 179.40 + 294.82 = 536.82.
    const input = applied(30_000, 3154.45, y2023);
    expect(input.seClass4NIDue).toBe(536.82);
    expect(class4AnnualMaximumWorking(input)).toBe(
      "The yearly maximum is £3,393.00 at 9% on the £37,700.00 between the profit limits + £182.85 for 53 weeks of Class 2 − £3,154.45 Class 1 − £179.40 Class 2 paid + £294.82 at 2% on the remaining £14,741.11 of profit = £536.82.",
    );
  });

  it("to 2023/24, Case 3 names the Class 1 and Class 2 together", () => {
    // Salary 60,000: Class 1 at 11.5% on 37,700 = 4,335.50; with Class 2 paid 179.40 that is
    // 4,514.90, which covers 3,393 + 182.85 = 3,575.85. Profit 20,000: 7,430 x 2% = 148.60.
    expect(class4AnnualMaximumWorking(applied(20_000, 4335.5, y2023))).toBe(
      "Class 1 and Class 2 of £4,514.90 cover all £3,575.85 at 9% on the £37,700.00 between the profit limits, with 53 weeks of Class 2, so the yearly maximum is £148.60 at 2% on the £7,430.00 of profit between the profit limits = £148.60.",
    );
  });

  it("states a penny of real rounding when parts rounded on their own miss the maximum", () => {
    // Made-up steps: Step 8 0.005 and Step 9 0.005 each round up to 0.01, but the maximum is
    // 0.005 + 0.005 = 0.01 rounded once. 0.01 + 0.01 - 0.01 rounding = 0.01.
    const steps = {
      mainPercentText: "6%",
      upperPercentText: "2%",
      step1: 100,
      step2: 6,
      class2For53Weeks: 0,
      class1AtMainRate: 10,
      class2Paid: 0,
      step4: 0,
      step7: 0.25,
      step8: 0.005,
      profitsAboveUpperLimit: 0.25,
      step9: 0.005,
    };
    expect(
      class4AnnualMaximumWorking({
        class4AnnualMaximumApplied: true,
        seClass4NIDue: 0.01,
        class4AnnualMaximum: { maximum: 0.01, case: 3, steps },
      }),
    ).toBe(
      "Class 1 of £10.00 covers all £6.00 at 6% on the £100.00 between the profit limits, so the yearly maximum is £0.01 at 2% on the £0.25 of profit between the profit limits + £0.01 at 2% on £0.25 of profit above the upper limit − £0.01 rounding = £0.01. Each amount is rounded to the penny, so £0.01 of rounding makes the parts add up.",
    );
  });

  it("is null when the maximum did not lower Class 4", () => {
    // Profit 19,000, Class 1 1,394.40: the maximum 867.60 is above the 385.80 on the profit.
    expect(
      class4AnnualMaximumWorking({ ...applied(19_000, 1394.4), class4AnnualMaximumApplied: false }),
    ).toBeNull();
  });

  it("is null in Case 1, where the maximum is Step Four itself", () => {
    // Class 1 100, profit 13,000: Step 4 2,162 is more than 100 + 430 x 6% (25.80): Case 1.
    const input = applied(13_000, 100);
    expect(input.class4AnnualMaximum.case).toBe(1);
    expect(class4AnnualMaximumWorking(input)).toBeNull();
  });

  it("is null when its lines would not add up to the engine's Class 4", () => {
    // Case 2 steps for profit 30,000 add up to 393.67; a Class 4 of 400 is 6.33 away.
    expect(
      class4AnnualMaximumWorking({ ...applied(30_000, 2194.4), seClass4NIDue: 400 }),
    ).toBeNull();
  });
});

describe("class4AnnualMaximumWorking on made-up steps", () => {
  // Made-up Case 3 steps, to reach lines the engine's own figures never give together.
  const case3Steps = {
    mainPercentText: "6%",
    upperPercentText: "2%",
    step1: 100,
    step2: 6,
    class2For53Weeks: 0,
    class1AtMainRate: 10,
    class2Paid: 0,
    step4: 0,
    step7: 0,
    step8: 0,
    profitsAboveUpperLimit: 500,
    step9: 10,
  };

  it("leaves out a nil Step Eight: 500 x 2% = 10.00 above the upper limit only", () => {
    expect(
      class4AnnualMaximumWorking({
        class4AnnualMaximumApplied: true,
        seClass4NIDue: 10,
        class4AnnualMaximum: { maximum: 10, case: 3, steps: case3Steps },
      }),
    ).toBe(
      "Class 1 of £10.00 covers all £6.00 at 6% on the £100.00 between the profit limits, so the yearly maximum is £10.00 at 2% on £500.00 of profit above the upper limit = £10.00.",
    );
  });

  it("is null with no lines to write: Steps Eight and Nine both nil", () => {
    expect(
      class4AnnualMaximumWorking({
        class4AnnualMaximumApplied: true,
        seClass4NIDue: 0,
        class4AnnualMaximum: {
          maximum: 0,
          case: 3,
          steps: { ...case3Steps, profitsAboveUpperLimit: 0, step9: 0 },
        },
      }),
    ).toBeNull();
  });
});
