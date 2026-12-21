import { describe, expect, it } from "vite-plus/test";
import { selectUkWhatIfVectors } from "./test-vectors/uk-whatif.vectors.js";
import type { UkTaxYear } from "./types.js";
import {
  calculateChildBenefitAnnual,
  calculateCoupleHicbc,
  calculateHicbc,
  calculateHicbcPercent,
  childBenefitWeeksInTaxYear,
  coupleHicbcLiableIsViewer,
} from "./uk-hicbc.js";
import type { CouplePerson, HouseholdHigherIncome } from "./uk-hicbc.js";
import { getUkTaxYearRules } from "./uk-tax-year.js";

const rules = (y: UkTaxYear) => getUkTaxYearRules(y);
const charge = (y: UkTaxYear, ani: number, children: number) => {
  const r = rules(y);
  return calculateHicbc(ani, calculateChildBenefitAnnual(children, r), r).charge;
};

describe("hicbc vectors (E25-T2, hand-derived, UNVERIFIED)", () => {
  const vectors = selectUkWhatIfVectors({ kind: "hicbc" });
  it("has vectors", () => expect(vectors.length).toBeGreaterThan(0));
  for (const v of vectors) {
    it(v.id, () => {
      const ani = v.input.adjustedNetIncome as number;
      const children = v.input.children as number;
      expect(charge(v.taxYear, ani, children)).toBeCloseTo(v.expected, 2);
    });
  }
});

/**
 * ITEPA 2003 s.681H(3) (https://www.legislation.gov.uk/ukpga/2003/1/section/681H): a week counts in
 * a tax year if its Monday falls in the year (decider ruling adopted 20 Nov 2026). Counted by hand
 * from the calendar: 6 April 2020 and 5 April 2021 were both Mondays, so 2020/21 has 53; 6 April
 * 2026 and 5 April 2027 are both Mondays, so 2026/27 has 53. 2021/22: first Monday 12 April 2021,
 * last 4 April 2022, 52. 2027/28: first Monday 12 April 2027, last 3 April 2028, 52.
 */
describe("Child Benefit weeks in a tax year (ITEPA 2003 s.681H(3))", () => {
  it("is the number of Mondays from 6 April to the next 5 April", () => {
    expect(childBenefitWeeksInTaxYear("2020/21")).toBe(53);
    for (const y of ["2021/22", "2022/23", "2023/24", "2024/25", "2025/26"]) {
      expect(childBenefitWeeksInTaxYear(y), y).toBe(52);
    }
    expect(childBenefitWeeksInTaxYear("2026/27")).toBe(53);
    expect(childBenefitWeeksInTaxYear("2027/28")).toBe(52);
  });
  it("counts from the calendar, not a table of special years", () => {
    // 2032/33: 6 April 2032 is a Tuesday; first Monday 12 April 2032; 5 April 2033 is a Tuesday,
    // last Monday 4 April 2033; (357 days / 7) + 1 = 52.
    expect(childBenefitWeeksInTaxYear("2032/33")).toBe(52);
    // 2037/38: 6 April 2037 is a Monday and 5 April 2038 is a Monday: 53.
    expect(childBenefitWeeksInTaxYear("2037/38")).toBe(53);
    // 2031/32: 6 April 2031 is a Sunday, so 7 April 2031 is the first Monday; 5 April 2032 is a
    // Monday (2032 is a leap year): (364 / 7) + 1 = 53.
    expect(childBenefitWeeksInTaxYear("2031/32")).toBe(53);
    // 2036/37: starts on a Sunday (6 April 2036) and ends on a Sunday (5 April 2037), with no
    // 29 February (2037 is not a leap year), so 365 days. First Monday 7 April 2036, last Monday
    // 30 March 2037: (357 / 7) + 1 = 52. A Sunday start alone does not give 53 weeks.
    expect(childBenefitWeeksInTaxYear("2036/37")).toBe(52);
  });
  it("rejects a malformed year", () => {
    for (const bad of ["2026-27", "2026/28", "x2026/27", "2026/27x"]) {
      expect(() => childBenefitWeeksInTaxYear(bad), bad).toThrow(`not a tax year: ${bad}`);
    }
  });
});

describe("Child Benefit annual amount", () => {
  it("is eldest plus other children, times the weeks in the year", () => {
    // 2026/27 has 53 weeks: 27.05 x 53 = 1,433.65; (27.05 + 2 x 17.90) x 53 = 62.85 x 53 = 3,331.05.
    expect(calculateChildBenefitAnnual(1, rules("2026/27"))).toBe(1433.65);
    expect(calculateChildBenefitAnnual(3, rules("2026/27"))).toBe(3331.05);
    // 2025/26 has 52: 26.05 x 52 = 1,354.60.
    expect(calculateChildBenefitAnnual(1, rules("2025/26"))).toBe(1354.6);
  });
  it("is zero for no or invalid children", () => {
    expect(calculateChildBenefitAnnual(0, rules("2026/27"))).toBe(0);
    expect(calculateChildBenefitAnnual(-1, rules("2026/27"))).toBe(0);
    expect(calculateChildBenefitAnnual(Number.NaN, rules("2026/27"))).toBe(0);
  });
});

describe("HICBC boundaries, 100-step regime (2023/24)", () => {
  const r = rules("2023/24");
  it("threshold minus 1, at, and plus 1", () => {
    expect(calculateHicbcPercent(49_999, r)).toBe(0);
    expect(calculateHicbcPercent(50_000, r)).toBe(0);
    expect(calculateHicbcPercent(50_001, r)).toBe(0);
  });
  it("steps up on each full 100", () => {
    expect(calculateHicbcPercent(50_099, r)).toBe(0);
    expect(calculateHicbcPercent(50_100, r)).toBe(1);
    expect(calculateHicbcPercent(50_199, r)).toBe(1);
    expect(calculateHicbcPercent(50_200, r)).toBe(2);
    expect(calculateHicbcPercent(55_000, r)).toBe(50);
  });
  it("reaches 100% at 60,000 and stays capped", () => {
    expect(calculateHicbcPercent(59_999, r)).toBe(99);
    expect(calculateHicbcPercent(60_000, r)).toBe(100);
    expect(calculateHicbcPercent(60_001, r)).toBe(100);
    expect(calculateHicbcPercent(500_000, r)).toBe(100);
  });
});

describe("HICBC boundaries, 200-step regime (2024/25 onwards)", () => {
  for (const year of ["2024/25", "2025/26", "2026/27"] as const) {
    const r = rules(year);
    it(`${year} threshold, steps and cap`, () => {
      expect(calculateHicbcPercent(59_999, r)).toBe(0);
      expect(calculateHicbcPercent(60_000, r)).toBe(0);
      expect(calculateHicbcPercent(60_001, r)).toBe(0);
      expect(calculateHicbcPercent(60_199, r)).toBe(0);
      expect(calculateHicbcPercent(60_200, r)).toBe(1);
      expect(calculateHicbcPercent(60_399, r)).toBe(1);
      expect(calculateHicbcPercent(60_400, r)).toBe(2);
      expect(calculateHicbcPercent(70_000, r)).toBe(50);
      expect(calculateHicbcPercent(79_799, r)).toBe(98);
      expect(calculateHicbcPercent(79_800, r)).toBe(99);
      expect(calculateHicbcPercent(79_999, r)).toBe(99);
      expect(calculateHicbcPercent(80_000, r)).toBe(100);
      expect(calculateHicbcPercent(80_001, r)).toBe(100);
    });
  }
});

describe("calculateHicbc result and edge cases", () => {
  const r = rules("2025/26");
  it("splits Child Benefit into charge and net", () => {
    expect(calculateHicbc(70_000, 2000, r)).toEqual({
      childBenefitAnnual: 2000,
      chargePercent: 50,
      charge: 1000,
      netChildBenefit: 1000,
    });
  });
  it("charges nothing with no Child Benefit", () => {
    expect(calculateHicbc(90_000, 0, r).charge).toBe(0);
  });
  it("treats negative or non-finite inputs as zero", () => {
    expect(calculateHicbc(Number.NaN, 1000, r).charge).toBe(0);
    expect(calculateHicbc(90_000, -5, r).charge).toBe(0);
    expect(calculateHicbc(90_000, Number.NaN, r).charge).toBe(0);
  });
  it("never charges more than the Child Benefit", () => {
    // 100% of the total rounded down: 1,406.60 -> 1,406; 1,406 x 100% = 1,406. Net 0.60.
    const res = calculateHicbc(1e9, 1406.6, r);
    expect(res.charge).toBe(1406);
    expect(res.netChildBenefit).toBe(0.6);
  });
});

/**
 * ITEPA 2003 s.681C(3) (https://www.legislation.gov.uk/ukpga/2003/1/section/681C): the total Child
 * Benefit, the appropriate percentage and the charge are each rounded down to a whole number. Order
 * (coordinator ruling): total, then percentage, then multiply, then the charge.
 */
describe("HICBC rounding (ITEPA 2003 s.681C(3))", () => {
  const r = rules("2025/26");
  it("rounds the total Child Benefit down to whole pounds before the percentage", () => {
    // Total 1,354.60 -> 1,354. 50% of 1,354 = 677 (not 50% of 1,354.60 = 677.30).
    const res = calculateHicbc(70_000, 1354.6, r);
    expect(res.charge).toBe(677);
    expect(res.childBenefitAnnual).toBe(1354.6);
    expect(res.netChildBenefit).toBe(677.6);
  });
  it("rounds the charge down to whole pounds", () => {
    // Total 1,354.60 -> 1,354; 99% at ANI 79,800 (floor(19,800 / 200) = 99);
    // 1,354 x 99% = 1,340.46 -> 1,340.
    expect(calculateHicbc(79_800, 1354.6, r).charge).toBe(1340);
    // Total 1,354; 1% at ANI 60,200; 13.54 -> 13.
    expect(calculateHicbc(60_200, 1354.6, r).charge).toBe(13);
  });
  it("rounds a total of 0.99 down to 0, so no charge", () => {
    // floor(0.99) = 0; 0 x 100% = 0.
    expect(calculateHicbc(90_000, 0.99, r).charge).toBe(0);
  });
  it("leaves a whole-pound total and charge unchanged", () => {
    // 2,000 x 50% = 1,000, already whole.
    expect(calculateHicbc(70_000, 2000, r).charge).toBe(1000);
  });
});

describe("HICBC result fields", () => {
  const r = rules("2025/26");
  it("charges 0 when the percentage is 0", () => {
    expect(calculateHicbc(60_000, 1354.6, r)).toEqual({
      childBenefitAnnual: 1354.6,
      chargePercent: 0,
      charge: 0,
      netChildBenefit: 1354.6,
    });
  });
  it("exposes the thresholds on the year rules", () => {
    expect(rules("2024/25").hicbc.hicbcThresholdStart).toBe(60_000);
    expect(rules("2023/24").hicbc.hicbcStepWidth).toBe(100);
  });
});

const coupleRules = getUkTaxYearRules("2026/27");
const couple = (a: number, b: number, claimant: CouplePerson, children = 2) =>
  calculateCoupleHicbc({ adjustedNetIncome: { a, b }, claimant, children }, coupleRules);

describe("hicbcCouple vectors (E34 C2, hand-derived)", () => {
  const vectors = selectUkWhatIfVectors({ kind: "hicbcCouple" });
  it("has vectors", () => expect(vectors.length).toBeGreaterThan(0));
  for (const v of vectors) {
    it(v.id, () => {
      const result = calculateCoupleHicbc(
        {
          adjustedNetIncome: {
            a: v.input.adjustedNetIncomeA as number,
            b: v.input.adjustedNetIncomeB as number,
          },
          claimant: v.input.claimant as CouplePerson,
          children: v.input.children as number,
        },
        rules(v.taxYear),
      );
      expect(result?.charge[v.input.person as CouplePerson]).toBe(v.expected);
    });
  }
});

/**
 * The household comparison gives only which income is higher (E34 C6); `coupleHicbcLiableIsViewer`
 * turns that and who claims into whether the charge falls on the viewer. It must name the same
 * partner as `calculateCoupleHicbc` on every couple vector, taking each vector's `person` as the
 * viewer. Whenever the vector's charge on `person` is above 0, `person` must be the liable one; and
 * whenever the other partner's charge is above 0, `person` must not be.
 */
/** A vector input as a number, or NaN so the comparison fails loudly. */
const numberInput = (value: number | string | undefined): number =>
  typeof value === "number" ? value : Number.NaN;
/** A vector input as a partner, or a failure. */
const personInput = (value: number | string | undefined): CouplePerson => {
  if (value === "a" || value === "b") {
    return value;
  }
  throw new Error(`not a partner: ${String(value)}`);
};

describe("coupleHicbcLiableIsViewer agrees with calculateCoupleHicbc (E34 C6)", () => {
  const vectors = selectUkWhatIfVectors({ kind: "hicbcCouple" });
  it("has vectors", () => expect(vectors.length).toBeGreaterThan(0));
  for (const v of vectors) {
    it(v.id, () => {
      const person = personInput(v.input.person);
      const partner: CouplePerson = person === "a" ? "b" : "a";
      const children = numberInput(v.input.children);
      const income = {
        a: numberInput(v.input.adjustedNetIncomeA),
        b: numberInput(v.input.adjustedNetIncomeB),
      };
      const higher: HouseholdHigherIncome =
        income[person] > income[partner]
          ? "you"
          : income[person] < income[partner]
            ? "other"
            : "equal";
      const claimant = personInput(v.input.claimant);
      const result = calculateCoupleHicbc(
        { adjustedNetIncome: income, claimant, children },
        rules(v.taxYear),
      );
      const liableIsViewer = coupleHicbcLiableIsViewer(higher, claimant === person);
      // The charge the pure rule puts on the viewer, on the viewer's own income alone.
      const viewerCharge = liableIsViewer ? charge(v.taxYear, income[person], children) : 0;
      expect(viewerCharge).toBe(v.expected);
      expect(viewerCharge).toBe(result?.charge[person]);
    });
  }
});

describe("coupleHicbcLiableIsViewer (E34 C6)", () => {
  it("puts the charge on the higher income, whoever claims", () => {
    expect(coupleHicbcLiableIsViewer("you", false)).toBe(true);
    expect(coupleHicbcLiableIsViewer("you", true)).toBe(true);
    expect(coupleHicbcLiableIsViewer("other", true)).toBe(false);
    expect(coupleHicbcLiableIsViewer("other", false)).toBe(false);
  });

  it("puts the charge on the claimant when the incomes are equal", () => {
    expect(coupleHicbcLiableIsViewer("equal", true)).toBe(true);
    expect(coupleHicbcLiableIsViewer("equal", false)).toBe(false);
  });
});

/**
 * ITEPA 2003 s.681B (https://www.legislation.gov.uk/ukpga/2003/1/section/681B, read 25 November
 * 2026): the partner whose adjusted net income is higher owes the charge, whoever claims; on equal
 * incomes the claimant owes it. 2026/27 two children: (27.05 + 17.90) x 53 = 2,382.35 -> 2,382.
 */
describe("calculateCoupleHicbc (E34 C2)", () => {
  it("charges the higher-income partner, whoever claims", () => {
    // 70,000: floor(10,000 / 200) = 50%; 2,382 x 50% = 1,191.
    for (const claimant of ["a", "b"] as const) {
      const r = couple(70_000, 65_000, claimant);
      expect(r?.chargedPerson, claimant).toBe("a");
      expect(r?.charge, claimant).toEqual({ a: 1191, b: 0 });
      expect(r?.chargePercent).toBe(50);
    }
    expect(couple(65_000, 70_000, "a")?.charge).toEqual({ a: 0, b: 1191 });
  });

  it("charges the claimant when the incomes are equal", () => {
    expect(couple(70_000, 70_000, "a")?.charge).toEqual({ a: 1191, b: 0 });
    expect(couple(70_000, 70_000, "b")?.charge).toEqual({ a: 0, b: 1191 });
    expect(couple(70_000, 70_000, "b")?.chargedPerson).toBe("b");
  });

  it("decides on a difference of one pound", () => {
    // 70,001 exceeds 70,000; floor(10,001 / 200) = 50%.
    expect(couple(70_000, 70_001, "a")?.charge).toEqual({ a: 0, b: 1191 });
    expect(couple(70_001, 70_000, "b")?.charge).toEqual({ a: 1191, b: 0 });
  });

  it("charges nobody when the higher income is not over the threshold", () => {
    const r = couple(60_000, 40_000, "b");
    expect(r?.chargedPerson).toBeNull();
    expect(r?.charge).toEqual({ a: 0, b: 0 });
    expect(r?.netChildBenefit).toBe(2382.35);
  });

  it("never adds the two incomes", () => {
    // 40,000 + 40,000 = 80,000 would be a 100% charge; each is under 60,000, so none is due.
    expect(couple(40_000, 40_000, "a")?.charge).toEqual({ a: 0, b: 0 });
  });

  it("reports the Child Benefit and what is left after the charge", () => {
    const r = couple(70_000, 65_000, "b");
    expect(r?.childBenefitAnnual).toBe(2382.35);
    // 2,382.35 - 1,191.
    expect(r?.netChildBenefit).toBe(1191.35);
  });

  it("is null when either income is not a number", () => {
    expect(couple(Number.NaN, 70_000, "a")).toBeNull();
    expect(couple(70_000, Number.POSITIVE_INFINITY, "a")).toBeNull();
  });
});
