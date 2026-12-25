import { SAVED_PLANS_MAX } from "@flump/api-contract";
import { FREE_PLAN_LIMITS } from "@flump/business-details";
import { describe, expect, it } from "vite-plus/test";
import { PLUS_PAGE, plusBenefitsOn, plusCompareRows, plusLead } from "./plusBenefits.js";

const EVERY_PAGE = ["debt", "pension", "mortgage", "retirement", "invoicing"];

/** Null is every switch on, as both apps read it. */
const benefits = (
  areas: ReadonlyArray<string> | null,
  country = "GB",
  enabledPages: ReadonlyArray<string> = EVERY_PAGE,
) => plusBenefitsOn((area) => areas === null || areas.includes(area), { country, enabledPages });

const ALL = benefits(null);

describe("what the Plus page offers", () => {
  it("offers the 17 kinds of chart that are not free, and every other part", () => {
    expect(ALL.charts).toEqual([
      "line",
      "bar",
      "steps",
      "ownAndOwe",
      "goalMarks",
      "thenAndNow",
      "inAndOut",
      "daysWorked",
      "taxSteps",
      "paySplit",
      "billMonths",
      "debtPath",
      "retirementIncome",
      "pensionPath",
      "homePath",
      "allowances",
      "invoiceMonths",
    ]);
    expect(ALL).toMatchObject({ plans: true, goalOrder: true, connectAi: true, invoices: true });
    expect(PLUS_PAGE.charts.words(ALL.charts.length)).toBe(
      "Everyone gets three charts on Home. With Plus you can add 17 more kinds and choose what each one counts.",
    );
  });

  it("counts only the charts Home offers with the areas this person has on", () => {
    const { charts } = benefits(null, "GB", ["debt"]);
    expect(charts).toContain("debtPath");
    expect(charts).not.toContain("invoiceMonths");
    expect(charts).not.toContain("homePath");
  });

  it("leaves out each part whose switch is off, and the charts drawn from it", () => {
    const on = benefits(["plus", "homeCharts", "connectAi"]);
    expect(on.charts).toHaveLength(7);
    expect(on.charts).not.toContain("daysWorked");
    expect(on.charts).not.toContain("taxSteps");
    expect(on).toMatchObject({ plans: false, goalOrder: false, invoices: false, receipts: false });
    const { everyone, work } = plusCompareRows(on);
    expect(everyone.map(({ name }) => name)).toEqual([
      "Accounts, budget, income, savings and debts",
      "Charts on Home",
      "Connect AI",
      "Exporting and deleting your data",
    ]);
    expect(everyone[1]).toMatchObject({ free: "3 charts", plus: "10 kinds you can change" });
    expect(work).toEqual([]);
  });

  it("offers receipts for Self Assessment only in the UK", () => {
    expect(ALL.receipts).toBe(true);
    const abroad = benefits(["selfAssessment", "workLog"], "IE");
    expect(abroad.receipts).toBe(false);
    expect(PLUS_PAGE.work.words(abroad)).not.toContain("receipt");
  });

  it("offers the charts worked out with UK rules only in the UK", () => {
    const abroad = benefits(null, "IE");
    expect(ALL.charts.filter((type) => !abroad.charts.includes(type))).toEqual([
      "taxSteps",
      "paySplit",
      "retirementIncome",
      "pensionPath",
      "allowances",
    ]);
  });

  it("offers the order of goals only with Year plan, the page that keeps it", () => {
    expect(benefits(["goalsInOrder"]).goalOrder).toBe(false);
    expect(benefits(["yearPlan"]).goalOrder).toBe(false);
    expect(benefits(["goalsInOrder", "yearPlan"]).goalOrder).toBe(true);
  });

  it("offers receipts to a business too, which has the same yearly limit", () => {
    expect(benefits(["business"]).receipts).toBe(true);
    expect(benefits(["business"], "IE").receipts).toBe(true);
    expect(benefits(["workLog"]).receipts).toBe(false);
  });

  it.each([
    [
      null,
      "Add your own charts to Home, keep up to 100 plans and connect an AI assistant to the figures you have saved.",
    ],
    [
      ["connectAi", "workLog"],
      "Connect an AI assistant to the figures you have saved and issue invoices with no monthly limit.",
    ],
    [["selfAssessment"], "Attach receipts with no yearly limit."],
    [[], ""],
  ] as const)("opens with the parts that are on (%#)", (features, line) => {
    expect(plusLead(benefits(features))).toBe(line);
  });

  it("says the limits the free plan and Plus really have", () => {
    expect(FREE_PLAN_LIMITS).toMatchObject({
      savedPlans: 1,
      invoicesPerMonth: 3,
      receiptsPerTaxYear: 20,
    });
    expect(SAVED_PLANS_MAX).toBe(100);
    expect(PLUS_PAGE.plans.words).toContain(
      "The free plan saves one plan and Plus saves up to 100.",
    );
    const { everyone, work } = plusCompareRows(ALL);
    expect([...everyone, ...work]).toEqual(
      expect.arrayContaining([
        { name: "Saved plans", free: "1", plus: "Up to 100" },
        { name: "Invoices you can issue", free: "3 a month", plus: "No limit" },
        { name: "Receipts you can attach", free: "20 a tax year", plus: "No limit" },
      ]),
    );
  });
});
