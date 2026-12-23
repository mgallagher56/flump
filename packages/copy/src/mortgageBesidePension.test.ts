import type { MortgageBesidePension } from "@flump/finance-engine/mortgage-beside-pension";
import { describe, expect, it } from "vite-plus/test";
import {
  BESIDE_PENSION,
  besidePensionAnnouncement,
  besidePensionGap,
  besidePensionSides,
  PAY_IN_OPTIONS,
  withdrawalTaxOption,
} from "./mortgageBesidePension.js";
import { PENSION_ACCESS_LINES } from "./pensionAccess.js";

type Ready = Extract<MortgageBesidePension, { status: "ready" }>;

/** The plan's example A. */
const result = (pension: Partial<Ready["pension"]> = {}): Ready => ({
  status: "ready",
  months: 120,
  maxYears: 18,
  endsWithMortgage: false,
  overpay: { paidIn: 24_000, interest: 6240, total: 30_240 },
  pension: {
    paidIn: 24_000,
    relief: 6000,
    growth: 8591,
    tax: 5789,
    total: 32_802,
    range: { lower: 28_177, higher: 38_276 },
    monthlyIn: 250,
    monthlyInFromRule: null,
    notes: [],
    ...pension,
  },
});
const chosen = {
  payIn: "own",
  salarySacrifice: false,
  growthPct: 5,
  withdrawalTaxPct: 20,
  interestOnly: false,
  monthly: 200,
} as const;

const wordsOf = (ready: Ready) =>
  besidePensionSides(ready, chosen).map((side) => [
    side.id,
    side.title,
    side.totalLabel,
    ...side.rows.map((row) => row.label),
    ...side.lines.map((line) => line.replaceAll(/£[\d,.]+/g, "£")),
  ]);

describe("besidePensionSides", () => {
  it("gives both sides the same rows in the same order, the mortgage first", () => {
    const [overpay, pension] = besidePensionSides(result(), chosen);
    expect([overpay.id, pension.id]).toEqual(["overpay", "pension"]);
    expect(overpay.rows.map((row) => row.id)).toEqual(["paid-in", "relief", "growth", "tax"]);
    expect(pension.rows.map((row) => row.id)).toEqual(overpay.rows.map((row) => row.id));
    expect(overpay.rows.map((row) => row.value)).toEqual(["£24,000", "£0", "£6,240", "£0"]);
    expect(pension.rows.map((row) => row.value)).toEqual([
      "£24,000",
      "£6,000",
      "£8,591",
      "−£5,789",
    ]);
    expect([overpay.total, pension.total]).toEqual(["£30,240", "£32,802"]);
  });

  it("names the assumption in the row it sets", () => {
    const [, pension] = besidePensionSides(result(), {
      ...chosen,
      growthPct: 3.5,
      withdrawalTaxPct: 40,
    });
    expect(pension.rows[2]?.label).toBe("Projected growth at 3.5% a year");
    expect(pension.rows[3]?.label).toBe("Tax when taken out, at 40%");
  });

  it("keeps its words and order when the mortgage side is the larger", () => {
    expect(wordsOf(result({ total: 12_000 }))).toEqual(wordsOf(result()));
  });

  it("says when a pension can be taken, its range and what is not counted", () => {
    const [, pension] = besidePensionSides(result(), chosen);
    expect(pension.lines).toEqual([
      ...PENSION_ACCESS_LINES,
      "At 2% growth a year the total is £28,177. At 8% it is £38,276.",
      "£250.00 a month goes in for £200 less take-home pay.",
      "Not counted: extra relief that people who pay tax above the basic rate can claim, and the Child Benefit charge.",
      "A lower annual allowance applies to some people. This uses the standard one.",
    ]);
  });

  it("through work: the lower deductions, the April 2029 change and the student loan", () => {
    const [overpay, pension] = besidePensionSides(
      result({ monthlyIn: 277.777, monthlyInFromRule: 250 }),
      { ...chosen, payIn: "work", salarySacrifice: true },
    );
    expect(pension.rows[1]?.label).toBe("Added by lower deductions from pay");
    expect(overpay.rows[1]?.label).toBe("Added by lower deductions from pay");
    expect(pension.lines).toContain("£277.78 a month goes in for £200 less take-home pay.");
    expect(pension.lines).toContain(
      "From April 2029 it is £250.00 a month in this estimate. National Insurance is planned on pay given up above £2,000 a year. The law allowing it has passed, and the rules setting the limit are still to come.",
    );
    expect(pension.lines).toContain(
      "With salary sacrifice, lower pay also lowers student loan repayments. The amount going in counts that, but not the cost of repaying the loan more slowly.",
    );
    expect(pension.lines).toContain(
      "Not counted: anything an employer adds, and the Child Benefit charge.",
    );
    const [, unchanged] = besidePensionSides(result(), {
      ...chosen,
      payIn: "work",
      salarySacrifice: true,
    });
    expect(unchanged.lines.join(" ")).not.toContain("April 2029");
  });

  it("a student loan plan left out of the sum is said in place of the line that counts it", () => {
    const [, pension] = besidePensionSides(result({ notes: ["Left out."] }), {
      ...chosen,
      payIn: "work",
      salarySacrifice: true,
    });
    expect(pension.lines).toContain("Left out.");
    expect(pension.lines.join(" ")).not.toContain("counts that");
  });

  it("a contribution taken before Income Tax leaves student loan repayments alone", () => {
    const [, pension] = besidePensionSides(result(), { ...chosen, payIn: "work" });
    expect(pension.lines.join(" ")).not.toContain("student loan");
    expect(pension.lines).toContain(
      "Not counted: anything an employer adds, and the Child Benefit charge.",
    );
  });

  it("shows the pence of an amount that has them", () => {
    const [, pension] = besidePensionSides(result({ monthlyIn: 250.625 }), {
      ...chosen,
      monthly: 200.5,
    });
    expect(pension.lines).toContain("£250.63 a month goes in for £200.50 less take-home pay.");
  });

  it("is read out as both totals, the mortgage first, with no comparison", () => {
    expect(besidePensionAnnouncement(besidePensionSides(result(), chosen))).toBe(
      "Overpaying the mortgage. After 10 years, less owed on the mortgage (estimate): £30,240. Paying into a pension. After 10 years, in the pension after tax (estimate): £32,802.",
    );
  });

  it("says what an interest-only total is made of", () => {
    const [overpay] = besidePensionSides(result(), { ...chosen, interestOnly: true });
    expect(overpay.totalLabel).toBe(
      "After 10 years, less owed and lower interest payments (estimate)",
    );
    expect(overpay.rows[2]?.label).toBe("Lower interest payments over the period");
  });

  it("no tax row reads as minus nothing", () => {
    const [, pension] = besidePensionSides(result({ tax: 0 }), { ...chosen, withdrawalTaxPct: 0 });
    expect(pension.rows[3]).toMatchObject({ label: "Tax when taken out, at 0%", value: "£0" });
  });

  it("never ranks the sides or tells anyone what to do", () => {
    const words = [
      ...Object.values(BESIDE_PENSION),
      ...Object.values(PAY_IN_OPTIONS),
      ...besidePensionSides(result({ monthlyInFromRule: 240 }), {
        ...chosen,
        payIn: "work",
        salarySacrifice: true,
      }).flatMap((side) => [
        side.title,
        side.totalLabel,
        ...side.rows.map((row) => row.label),
        ...side.lines,
      ]),
    ].join(" ");
    expect(words).not.toMatch(
      /\b(better|best|worse|more than|gives more|higher total|winner|should|recommend|instead|worth it|beats?)\b/i,
    );
  });
});

describe("the rest of the words", () => {
  it("names each tax choice", () => {
    expect([0, 20, 45].map(withdrawalTaxOption)).toEqual(["No tax", "20% tax", "45% tax"]);
  });

  it("says why there are no figures", () => {
    expect(besidePensionGap("pay-too-low")).toBe(
      "This amount is more than your saved pay can cover. Try a smaller amount.",
    );
  });
});
