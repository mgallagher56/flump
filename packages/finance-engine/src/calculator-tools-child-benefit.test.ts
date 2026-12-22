import { describe, expect, it } from "vite-plus/test";
import {
  CHILD_BENEFIT_TOOL_EXAMPLE,
  CHILD_BENEFIT_TOOL_LIMITS,
  childBenefitTool,
} from "./calculator-tools-child-benefit.js";
import type { ChildBenefitToolInput } from "./calculator-tools-child-benefit.js";
import { selectChildBenefit } from "./child-benefit.js";

const NOW = new Date("2026-12-22T12:00:00Z");
const tool = (change: Partial<ChildBenefitToolInput> = {}, now = NOW) =>
  childBenefitTool({ ...CHILD_BENEFIT_TOOL_EXAMPLE, ...change }, now);
const percent = (higherIncome: number) => tool({ higherIncome }).estimate.charge?.percent;

describe("childBenefitTool", () => {
  it("starts from 2 children and £65,000, at 2026/27 rates", () => {
    // (£27.05 + £17.90) x 53 = £2,382.35. 25% of £2,382 is £595.50, rounded down.
    expect(tool()).toMatchObject({
      year: "2026/27",
      banner: { show: false },
      estimate: {
        children: 2,
        weeks: 53,
        annual: 2382.35,
        charge: { percent: 25, amount: 595, left: 1787.35 },
      },
    });
  });

  it("has no charge at £60,000 and £60,199, 1% from £60,200, and all of it from £80,000", () => {
    expect(percent(60_000)).toBe(0);
    expect(percent(60_199)).toBe(0);
    expect(percent(60_200)).toBe(1);
    expect(percent(79_999)).toBe(99);
    expect(percent(80_000)).toBe(100);
    expect(percent(150_000)).toBe(100);
  });

  it("a blank income leaves the charge unknown, never £0, and a negative one counts as £0", () => {
    expect(tool({ higherIncome: null }).estimate.charge).toBeNull();
    expect(tool({ higherIncome: -5 }).estimate.charge).toMatchObject({ percent: 0, amount: 0 });
  });

  it("agrees with the Income page's section for the same number and income", () => {
    for (const children of [1, 2, 5, 12]) {
      for (const higherIncome of [null, 45_000, 60_350, 71_234, 95_000]) {
        expect(tool({ children, higherIncome }).estimate).toEqual(
          selectChildBenefit({ children, higherIncome, taxYear: "2026/27" }),
        );
      }
    }
  });

  it("keeps the number of children from 1 to 12", () => {
    expect(tool({ children: 0 }).estimate.children).toBe(1);
    expect(tool({ children: 40 }).estimate.children).toBe(12);
  });

  it("moves the income by one step of the charge", () => {
    expect(CHILD_BENEFIT_TOOL_LIMITS.higherIncome.step).toBe(tool().rules.chargeStep);
  });

  it("shows the rates notice once the calendar is in a year with no confirmed rates", () => {
    expect(tool({}, new Date("2027-04-06T12:00:00Z")).banner.show).toBe(true);
    expect(tool({}, new Date("2040-06-01T12:00:00Z")).banner).toMatchObject({
      show: true,
      isFallback: true,
      calendarYear: "2040/41",
    });
  });
});
