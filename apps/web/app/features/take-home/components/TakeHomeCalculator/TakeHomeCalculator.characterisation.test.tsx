import { fireEvent } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { DEFAULT_PROFILE } from "~/hooks/useUserProfile";
import type { UserProfile } from "~/hooks/useUserProfile";
import { withRootLoader } from "~/test/rootLoaderRouter";
import customRender from "~/testUtils/customRender";
import { TakeHomeCalculator } from "./TakeHomeCalculator";

/**
 * The Take-home pay page's states, cards and sums as web works them out today, pinned before they
 * move into the engine (E12 S13 PR 1, the S5 method). Written and run against web's own code first;
 * after the move only the import lines may change, never an expected value. Every case renders the
 * page from a saved profile through the root loader, so what is pinned is what the page shows.
 *
 * All cases run on 3 December 2026 (2026/27, England, Wales and Northern Ireland rates): Personal
 * Allowance £12,570, basic rate 20% to £50,270, employee Class 1 NI 8% from £12,570 to £50,270,
 * Plan 2 9% above £29,385.
 */

vi.mock("react-router", async () => await vi.importActual("react-router"));

const EMPLOYED: Partial<UserProfile> = {
  employmentType: "employed",
  pensionPercent: 5,
  isSalarySacrifice: false,
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
};

const render = (salary: number | null, overrides: Partial<UserProfile> = {}) =>
  customRender(<TakeHomeCalculator initialSalary={salary} />, {
    wrapper: withRootLoader({ userProfile: { ...DEFAULT_PROFILE, ...EMPLOYED, ...overrides } }),
  });

const heroText = (container: HTMLElement) =>
  container.querySelector('[data-tone="hero"]')?.textContent ?? null;

/** The strip as label and shown value, in order ("None" or "Not set" where no figure shows). */
const strip = (container: HTMLElement) =>
  [...container.querySelectorAll('[data-kpi-card]:not([data-tone="hero"])')].map((card) => [
    card.querySelector("[data-kpi-label]")?.textContent,
    (card.querySelector("[data-kpi-value]") ?? card.querySelector('[data-unknown="true"]'))
      ?.textContent,
  ]);

/** The bar's key: the pay before tax over it, then each part and its amount. */
const bar = (container: HTMLElement) => [
  container.querySelector("#pay-bar-header")?.textContent?.match(/£[\d,]+/)?.[0],
  ...[...container.querySelectorAll("#pay-bar dl > div")].map((row) => [
    row.querySelector("dt")?.textContent,
    row.querySelector("dd:last-child")?.textContent,
  ]),
];

const openZone = (getByRole: (role: string, opts: { name: string }) => HTMLElement) =>
  fireEvent.click(getByRole("button", { name: "Show estimate: change your pay" }));

const outcome = (container: HTMLElement) =>
  container.querySelector("#pay-change-outcome")?.textContent ??
  container.querySelector('[id="pay-change-outcome"]')?.textContent ??
  null;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-03T12:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("take-home characterisation: the state choice", () => {
  test("no salary: the add-salary prompt, no strip", () => {
    const { container, getByText } = render(null);
    expect(
      getByText("Add your salary before tax to see an estimate of your take-home pay."),
    ).toBeDefined();
    expect(strip(container)).toEqual([]);
  });

  test("three facts missing: listed with commas and 'and', the salary beneath", () => {
    const { container, getByText } = render(40_000, {
      employmentType: null,
      pensionPercent: null,
      isSalarySacrifice: null,
    });
    expect(
      getByText(
        "Add your employment type, pension contribution and pension method to see an estimate of your take-home pay.",
      ),
    ).toBeDefined();
    expect(strip(container)).toEqual([["Salary before tax", "£40,000"]]);
  });

  test("two facts missing: joined with 'and'", () => {
    const { getByText } = render(40_000, { pensionPercent: null, isSalarySacrifice: null });
    expect(
      getByText(
        "Add your pension contribution and pension method to see an estimate of your take-home pay.",
      ),
    ).toBeDefined();
  });

  test("self-employed with no pension: only the pension contribution is asked for", () => {
    const { getByText } = render(40_000, {
      employmentType: "self-employed",
      pensionPercent: null,
      isSalarySacrifice: null,
    });
    expect(
      getByText("Add your pension contribution to see an estimate of your take-home pay."),
    ).toBeDefined();
  });

  test("refused (Scottish rates for 2027/28): the engine's line, the salary beneath", () => {
    vi.setSystemTime(new Date("2027-05-01T12:00:00Z"));
    const { container } = render(40_000, { taxRegion: "SCOTLAND" });
    expect(container.textContent).toContain(
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
    );
    expect(heroText(container)).toBeNull();
    expect(strip(container)).toEqual([["Salary before tax", "£40,000"]]);
  });

  test("typed take-home: the figure as entered, the parts behind one prompt", () => {
    // 2,500.40 typed, rounded to the pound: £2,500.
    const { container, getByText, queryByLabelText } = render(null, {
      annualSalary: null,
      monthlyTakeHome: 2500.4,
    });
    expect(heroText(container)).toBe("Monthly take-home pay£2,500The take-home pay you entered");
    expect(getByText("Add your salary before tax to see what comes off your pay")).toBeDefined();
    expect(strip(container)).toEqual([]);
    expect(queryByLabelText("Increase or decrease in pay a year, before tax")).toBeNull();
  });
});

describe("take-home characterisation: the worked-out bar", () => {
  test("£32,000, 5% net-pay pension, no loan: each part in its own row", () => {
    // Pension 1,600; tax (30,400 - 12,570) x 20% = 3,566; NI (32,000 - 12,570) x 8% = 1,554.40.
    // Take-home 25,279.60 a year, 2,106.63 a month: £2,107. Pay before tax 2,666.67: £2,667.
    // Tax 297.17 and NI 129.53 round to 297 + 130 = 427; pension 133.33: 133. 2,667 - 427 - 133 =
    // 2,107, so no rounding pound moves.
    const { container } = render(32_000);
    expect(heroText(container)).toContain("£2,107");
    expect(heroText(container)).toContain("After tax and deductions");
    expect(bar(container)).toEqual([
      "£2,667",
      ["Take-home pay", "£2,107"],
      ["Income Tax", "£297"],
      ["National Insurance", "£130"],
      ["Pension", "£133"],
    ]);
  });

  test("no pension and no loan: Income Tax, then National Insurance", () => {
    // Tax (32,000 - 12,570) x 20% = 3,886, a month 323.83: £324. NI 1,554.40, a month 129.53:
    // £130. Take-home 26,559.60, a month 2,213.30: £2,213 = 2,667 - 324 - 130.
    const { container } = render(32_000, { pensionPercent: 0 });
    expect(heroText(container)).toContain("£2,213");
    expect(bar(container)).toEqual([
      "£2,667",
      ["Take-home pay", "£2,213"],
      ["Income Tax", "£324"],
      ["National Insurance", "£130"],
    ]);
  });

  test("below the Personal Allowance with no pension: all of it is taken home", () => {
    // £10,000 is under £12,570, so no tax and no NI. 10,000 / 12 = 833.33: £833.
    const { container } = render(10_000, { pensionPercent: 0 });
    expect(heroText(container)).toContain("£833");
    expect(bar(container)).toEqual(["£833", ["Take-home pay", "£833"]]);
  });

  test("a loan and no pension", () => {
    // Plan 2: (32,000 - 29,385) x 9% = 235.35 a year, 19.61 a month: £20. Tax 324 + NI 130 as
    // above. Take-home 26,559.60 - 235.35 = 26,324.25, a month 2,193.69: £2,194, but 2,667 - 324 -
    // 130 - 20 = 2,193, so the pound of rounding comes off the largest part (tax, 323): 453.
    const { container } = render(32_000, { pensionPercent: 0, studentLoanPlans: ["PLAN_2"] });
    expect(bar(container)).toEqual([
      "£2,667",
      ["Take-home pay", "£2,194"],
      ["Income Tax", "£323"],
      ["National Insurance", "£130"],
      ["Student loan", "£20"],
    ]);
  });

  test("a pension and a loan", () => {
    const { container } = render(42_000, { studentLoanPlans: ["PLAN_2"] });
    expect(heroText(container)).toContain("£2,579");
    expect(bar(container)).toEqual([
      "£3,500",
      ["Take-home pay", "£2,579"],
      ["Income Tax", "£455"],
      ["National Insurance", "£196"],
      ["Pension", "£175"],
      ["Student loan", "£95"],
    ]);
  });

  test("self-employed £40,000, 5% pension", () => {
    // Pension 2,000; tax (38,000 - 12,570) x 20% = 5,086; Class 4 NI (40,000 - 12,570) x 6% =
    // 1,645.80. Take-home 31,268.20, a month 2,605.68: £2,606. Tax 423.83 (424), NI 137.15 (137),
    // pension 166.67 (167): 3,333 - 424 - 137 - 167 = 2,605, so tax gives a pound: 423 + 137 = 560.
    const { container } = render(40_000, {
      employmentType: "self-employed",
      isSalarySacrifice: null,
    });
    expect(heroText(container)).toContain("£2,606");
    expect(bar(container)).toEqual([
      "£3,333",
      ["Take-home pay", "£2,606"],
      ["Income Tax", "£423"],
      ["National Insurance", "£137"],
      ["Pension", "£167"],
    ]);
  });
});

describe("take-home characterisation: the details", () => {
  test("the bar holds the parts only: no share, pay after pension or estimate lines", () => {
    // Owner, 20 December 2026 (T5): the share not taken home (21% on £32,000), pay after pension
    // (£30,400), the estimate note and the assumption lines left the page.
    const { container } = render(32_000, { taxRegion: null });
    const text = container.textContent ?? "";
    expect(text).not.toContain("Share of pay not taken home");
    expect(text).not.toContain("£30,400");
    expect(text).not.toContain("based on the figures you entered");
    expect(text).not.toContain("Assuming England, Wales and Northern Ireland rates.");
  });

  test("a region not saved: the assumption stays in the hero's working", () => {
    const { container } = render(32_000, { taxRegion: null });
    const trigger = container.querySelector<HTMLElement>("#take-home-pay-working-trigger");
    if (!trigger) {
      throw new Error("the hero's working trigger is missing");
    }
    fireEvent.click(trigger);
    const body = container.ownerDocument.querySelector("#take-home-pay-working");
    expect(body?.textContent).toContain("Assuming England, Wales and Northern Ireland rates.");
  });

  test("a left-out loan is the hero's line, not repeated under it", () => {
    vi.setSystemTime(new Date("2027-05-01T12:00:00Z"));
    const line =
      "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.";
    const { container } = render(40_000, { studentLoanPlans: ["PLAN_1"] });
    expect(heroText(container)).toContain(line);
    expect(heroText(container)).not.toContain("After tax and deductions");
    expect(container.textContent?.split(line).length).toBe(2);
  });
});

describe("take-home characterisation: the pay rise", () => {
  test("the default £5,000 rise on £32,000 adds £283 a month", () => {
    // £37,000: pension 1,850; tax (35,150 - 12,570) x 20% = 4,516; NI (37,000 - 12,570) x 8% =
    // 1,954.40; take-home 28,679.60, a month 2,389.97: £2,390. 2,390 - 2,107 = £283.
    const { container, getByRole } = render(32_000);
    openZone(getByRole);
    expect(outcome(container)).toContain("+£283");
  });

  test("a £10,000 rise on £32,000 adds £566 a month", () => {
    // £42,000: pension 2,100; tax 5,466; NI 2,354.40; take-home 32,079.60, a month 2,673.30:
    // £2,673. 2,673 - 2,107 = £566.
    const { container, getByLabelText, getByRole } = render(32_000);
    openZone(getByRole);
    fireEvent.change(getByLabelText("Increase or decrease in pay a year, before tax"), {
      target: { value: "10000" },
    });
    expect(outcome(container)).toContain("+£566");
    fireEvent.click(getByRole("button", { name: "Hide estimate" }));
    expect(container.querySelector('[data-testid="scenario-zone-summary"]')?.textContent).toBe(
      "Your illustration: a £10,000 pay rise adds an estimated £566 a month to your take-home pay.",
    );
  });

  test("a £5,000 fall on £32,000 takes £284 a month off", () => {
    // £27,000: pension 1,350; tax (25,650 - 12,570) x 20% = 2,616; NI 14,430 x 8% = 1,154.40;
    // take-home 21,879.60, a month 1,823.30: £1,823. 1,823 - 2,107 = -£284.
    const { container, getByLabelText, getByRole } = render(32_000);
    openZone(getByRole);
    fireEvent.change(getByLabelText("Increase or decrease in pay a year, before tax"), {
      target: { value: "-5000" },
    });
    expect(outcome(container)).toContain("-£284minus £284 a month");
    fireEvent.click(getByRole("button", { name: "Hide estimate" }));
    expect(container.querySelector('[data-testid="scenario-zone-summary"]')?.textContent).toBe(
      "Your illustration: £5,000 less pay a year takes an estimated £284 a month off your take-home pay.",
    );
  });

  test("a rise of £0 shows no change, with no sign", () => {
    const { container, getByLabelText, getByRole } = render(32_000);
    openZone(getByRole);
    fireEvent.change(getByLabelText("Increase or decrease in pay a year, before tax"), {
      target: { value: "0" },
    });
    expect(outcome(container)).toBe("Change in take-home pay£0 a month");
    fireEvent.click(getByRole("button", { name: "Hide estimate" }));
    expect(container.querySelector('[data-testid="scenario-zone-summary"]')?.textContent).toBe(
      "Starting from your saved salary of £32,000 a year and your take-home pay above.",
    );
  });

  test("a rise across the higher rate threshold", () => {
    // £50,000: pension 2,500; tax (47,500 - 12,570) x 20% = 6,986; NI 37,430 x 8% = 2,994.40;
    // take-home 37,519.60, a month 3,126.63: £3,127. £70,000: pension 3,500; tax 37,700 x 20% =
    // 7,540 + (66,500 - 50,270) x 40% = 6,492, so 14,032; NI 37,700 x 8% = 3,016 + 19,730 x 2% =
    // 394.60, so 3,410.60; take-home 49,057.40, a month 4,088.12: £4,088. 4,088 - 3,127 = £961.
    const { container, getByLabelText, getByRole } = render(50_000);
    openZone(getByRole);
    fireEvent.change(getByLabelText("Increase or decrease in pay a year, before tax"), {
      target: { value: "20000" },
    });
    expect(outcome(container)).toContain("+£961plus £961 a month");
  });
});
