import type { PayRiseSaved } from "@flump/finance-engine/calculators";
import { dark, light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, Linking } from "react-native";
import { SETTLE_MS } from "../../components/ToolOutcome/ToolOutcome";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Calculator } from "./Calculator";

/**
 * The pay rise tool (E12 S14 PR D). The clock is web's characterisation run's (2026/27, confirmed
 * rates); `LATER` is a day in 2027/28, whose rates are provisional and which has no Plan 1
 * threshold and no Scottish rates yet. The 2026/27 figures used by hand: Personal Allowance
 * £12,570, basic rate 20% to £50,270 then 40%; employee NI 8% from £12,570 to £50,270 then 2%;
 * Plan 2 9% above £29,385.
 */
const NOW = new Date("2026-12-04T12:00:00Z");
const LATER = new Date("2027-06-01T12:00:00Z");
const SLUG = "uk-pay-rise-take-home-calculator";
const GUIDE = `https://app.test.invalid/tools/${SLUG}`;

const UNVERIFIED =
  "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.";

/** Saved pay as Pay hands it over: £52,000, England, Plan 2, 5% by salary sacrifice. */
const SAVED: PayRiseSaved = Object.freeze({
  salary: 52_000,
  taxRegion: "ENGLAND",
  studentLoanPlans: Object.freeze(["PLAN_2"]),
  isSalarySacrifice: true,
  pensionPercent: 5,
  taxYear: "2026/27",
});

async function show(
  fromPay?: PayRiseSaved,
  scheme: "light" | "dark" = "light",
  householdHigherIncome?: "you" | "other" | "equal" | null,
) {
  // No ApiProvider and no ShellContext: a tool that read anything would throw here.
  await render(
    <ThemeProvider scheme={scheme}>
      <Calculator
        slug={SLUG}
        guide={{ url: GUIDE, exact: true }}
        fromPay={fromPay}
        householdHigherIncome={householdHigherIncome}
      />
    </ThemeProvider>,
  );
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

async function retype(testID: string, text: string) {
  const u = user();
  await u.clear(screen.getByTestId(testID));
  if (text) {
    await u.type(screen.getByTestId(testID), text);
  }
}

const open = (testID: string) => fireEvent.press(screen.getByTestId(`${testID}-toggle`));

async function choose(testID: string, value: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await fireEvent.press(screen.getByTestId(`${testID}-option-${value}`));
}

const note = () => screen.queryByTestId("pay-rise-household-child-benefit");
const headline = () => screen.getByTestId("tool-outcome-headline-figure");
const deduction = (key: string) => screen.getByTestId(`pay-rise-deductions-list-row-${key}`);

/** The tool at £70,000 with a household answer, Child Benefit then switched on (E34 C6). */
async function showWith(answer: "you" | "other" | "equal" | null | undefined) {
  await show(undefined, "light", answer);
  await retype("tool-inputs-grossPay", "70000");
  await open("pay-rise-options");
  // Before Child Benefit is on, the answer changes nothing: no charge either way, £580.
  expect(headline()).toHaveTextContent("£580");
  expect(note()).toBeNull();
  await fireEvent.press(screen.getByTestId("pay-rise-child-benefit"));
}

function treeText(): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(screen.toJSON(), (key, value: unknown) => {
    if (key === "_owner") {
      return;
    }
    if (value && typeof value === "object") {
      if (seen.has(value)) {
        return;
      }
      seen.add(value);
    }
    return value;
  });
}

describe("Calculator: what you keep from a pay rise", () => {
  let fetchSpy: jest.SpyInstance;
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
    fetchSpy = jest.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no network"));
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it("web's example, £39,000: £720 of the next £1,000, and where the rest goes", async () => {
    await show();
    // By hand: £39,000 to £40,000 sits in the basic rate band and the NI main rate. Income Tax
    // 20% x 1,000 = £200; NI 8% x 1,000 = £80; 1,000 - 200 - 80 = £720.
    expect(headline()).toHaveTextContent("£720");
    expect(screen.getByText("Estimated take-home from the next £1,000")).toBeOnTheScreen();
    expect(screen.getByText("The rest goes to tax and other deductions.")).toBeOnTheScreen();
    expect(screen.getByTestId("pay-rise-year")).toHaveTextContent("As at tax year 2026/27");
    expect(screen.getByTestId("tool-inputs-grossPay")).toHaveDisplayValue("39,000");
    expect(screen.queryByTestId("pay-rise-from-pay")).toBeNull();
    // Confirmed rates: no banner, and the notice has no Unverified lead.
    expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
    expect(screen.getByTestId("projection-notice")).toHaveTextContent(/^Guidance, not advice\./);
    await open("pay-rise-deductions");
    expect(deduction("incomeTax")).toHaveProp("accessibilityLabel", "Income Tax, £200");
    expect(deduction("nationalInsurance")).toHaveProp(
      "accessibilityLabel",
      "National Insurance, £80",
    );
    // Rows at zero are left out, as web's.
    expect(screen.queryByTestId("pay-rise-deductions-list-row-studentLoan")).toBeNull();
    expect(screen.queryByTestId("pay-rise-deductions-list-row-hicbc")).toBeNull();
    expect(screen.queryByTestId("pay-rise-deductions-list-row-pension")).toBeNull();
  });

  it("Plan 2 at £45,000 adds the student loan row", async () => {
    await show();
    await retype("tool-inputs-grossPay", "45000");
    await open("pay-rise-options");
    await fireEvent.press(screen.getByTestId("pay-rise-loan-plan2"));
    // By hand: £45,000 is above Plan 2's £29,385, so 9% x 1,000 = £90 more comes off:
    // 1,000 - 200 - 80 - 90 = £630.
    expect(headline()).toHaveTextContent("£630");
    await open("pay-rise-deductions");
    expect(deduction("studentLoan")).toHaveProp("accessibilityLabel", "Student loan, £90");
  });

  it("above the higher rate threshold, £60,000: £580", async () => {
    await show();
    await retype("tool-inputs-grossPay", "60000");
    // By hand: Income Tax 40% x 1,000 = £400; NI 2% x 1,000 = £20; 1,000 - 420 = £580.
    expect(headline()).toHaveTextContent("£580");
  });

  it("the extra pension sentence, from web's £1,000 start", async () => {
    await show();
    expect(screen.queryByTestId("pay-rise-pension")).toBeNull();
    await open("pay-rise-options");
    await fireEvent.press(screen.getByTestId("pay-rise-model-pension"));
    expect(screen.getByTestId("tool-inputs-extraPension")).toHaveDisplayValue("1,000");
    // By hand: £1,000 more by salary sacrifice at £39,000 saves 20% tax (£200) and 8% NI (£80),
    // so take-home falls 1,000 - 280 = £720 and all £1,000 reaches the pension.
    expect(screen.getByTestId("pay-rise-pension")).toHaveTextContent(
      "An extra £1,000 a year into your pension would lower take-home by an estimated £720, and £1,000 would reach your pension.",
    );
    // The headline stays the next £1,000 of pay.
    expect(headline()).toHaveTextContent("£720");
    // Cleared, the field stays and the sentence goes.
    await retype("tool-inputs-extraPension", "");
    expect(screen.getByTestId("tool-inputs-extraPension")).toBeOnTheScreen();
    expect(screen.queryByTestId("pay-rise-pension")).toBeNull();
  });

  it("Scotland in a year with no Scottish rates shows the refusal line alone, never £0", async () => {
    jest.setSystemTime(LATER);
    await show();
    await open("pay-rise-options");
    await choose("pay-rise-region", "SCOTLAND");
    expect(screen.getByTestId("calculator-refusal")).toHaveTextContent(
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
    );
    expect(screen.getByTestId("pay-rise-year")).toHaveTextContent("As at tax year 2027/28");
    expect(screen.queryByTestId("tool-outcome")).toBeNull();
    expect(screen.queryByTestId("projection-notice")).toBeNull();
    expect(screen.queryByTestId("pay-rise-deductions")).toBeNull();
    expect(screen.queryAllByText(/£\d/)).toHaveLength(0);
  });

  it("provisional rates: the rates banner and the Unverified estimate lead, once", async () => {
    jest.setSystemTime(LATER);
    await show();
    expect(screen.getByTestId("tax-rates-status-banner")).toHaveTextContent(
      "2027/28 rates are provisional: announced but not yet confirmed. Figures may change.",
    );
    expect(screen.getByTestId("projection-notice")).toHaveTextContent(
      new RegExp(`^${UNVERIFIED.replaceAll(".", String.raw`\.`)} `),
    );
    expect(screen.getAllByTestId("projection-notice")).toHaveLength(1);
  });

  it("no chart: one link, to the tool's guide on the website, as on every tool", async () => {
    await show();
    expect(screen.queryByText("See the chart on the website")).toBeNull();
    expect(screen.getAllByRole("link", { name: /website/ })).toHaveLength(1);
    await user().press(
      screen.getByRole("link", { name: "Guide and common questions on the website" }),
    );
    expect(Linking.openURL).toHaveBeenCalledWith(GUIDE);
  });

  it("reads the result once the inputs settle, never on arrival", async () => {
    const announce = jest
      .spyOn(AccessibilityInfo, "announceForAccessibility")
      .mockImplementation(() => {});
    await show();
    await act(async () => jest.advanceTimersByTime(SETTLE_MS * 2));
    expect(announce).not.toHaveBeenCalled();
    await retype("tool-inputs-grossPay", "60000");
    await act(async () => jest.advanceTimersByTime(SETTLE_MS));
    // £580, worked out by hand above.
    expect(announce).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledWith("Take-home from the next £1,000: an estimated £580");
  });

  describe("opened from Pay (ruling 6)", () => {
    it("starts from the saved pay, with pence where the figures have them", async () => {
      await show(SAVED);
      expect(screen.getByTestId("pay-rise-from-pay")).toHaveTextContent(
        "This starts from your saved pay details. They stay as they are, whatever you change here.",
      );
      expect(screen.getByTestId("tool-inputs-grossPay")).toHaveDisplayValue("52,000");
      await open("pay-rise-options");
      // 5% of £52,000 = £2,600 by salary sacrifice.
      expect(screen.getByTestId("tool-inputs-pensionAmount")).toHaveDisplayValue("2,600");
      expect(screen.getByTestId("pay-rise-loan-plan2")).toHaveProp("accessibilityState", {
        checked: true,
        busy: false,
        disabled: false,
      });
      // By hand: pay after the sacrifice is 52,000 - 2,600 = 49,400, rising to 50,400. Income
      // Tax: 870 to £50,270 at 20% = 174, 130 above at 40% = 52, so £226. NI: 870 x 8% = 69.60
      // plus 130 x 2% = 2.60, so £72.20. Plan 2: 9% x 1,000 = £90. Take-home 1,000 - 226 -
      // 72.20 - 90 = £611.80.
      expect(headline()).toHaveTextContent("£611.80");
      await open("pay-rise-deductions");
      // One figure has pence, so every figure shows pence.
      expect(deduction("incomeTax")).toHaveProp("accessibilityLabel", "Income Tax, £226.00");
      expect(deduction("nationalInsurance")).toHaveProp(
        "accessibilityLabel",
        "National Insurance, £72.20",
      );
      expect(deduction("studentLoan")).toHaveProp("accessibilityLabel", "Student loan, £90.00");
    });

    it("no saved salary: web's £39,000 example and no from-Pay line", async () => {
      await show({ ...SAVED, salary: 0 });
      expect(screen.getByTestId("tool-inputs-grossPay")).toHaveDisplayValue("39,000");
      expect(screen.queryByTestId("pay-rise-from-pay")).toBeNull();
      // By hand: £39,000 with the saved Plan 2 and no pension (none without a saved salary):
      // tax 20% x 1,000 = 200, NI 8% x 1,000 = 80, Plan 2 9% x 1,000 = 90; 1,000 - 370 = £630.
      expect(headline()).toHaveTextContent("£630");
    });

    it.each([Number.NaN, Number.POSITIVE_INFINITY])(
      "a salary that is not a finite number (%s) counts as none: no from-Pay line",
      async (salary) => {
        await show({ ...SAVED, salary });
        expect(screen.getByTestId("tool-inputs-grossPay")).toHaveDisplayValue("39,000");
        expect(screen.queryByTestId("pay-rise-from-pay")).toBeNull();
      },
    );

    it.each([
      // £400,000 at 10% would hold pay at £150,000 but seed £40,000 of pension from £400,000.
      { salary: 400_000, pensionPercent: 10 },
      { salary: 1e300, pensionPercent: 500 },
      // 5% of £1,000,000 = £50,000: pay is past its limit and pension past £40,000.
      { salary: 1_000_000, pensionPercent: 5 },
      // £150,000 is inside the pay limit, but 30% (£45,000) is past the £40,000 pension limit.
      { salary: 150_000, pensionPercent: 30 },
      // A negative pension seed is below £0.
      { salary: 52_000, pensionPercent: -50 },
    ])(
      "a seed past the input limits ($salary at $pensionPercent%) drops the hand-over: web's example and no from-Pay line",
      async ({ salary, pensionPercent }) => {
        await show({ ...SAVED, salary, pensionPercent });
        expect(screen.queryByTestId("pay-rise-from-pay")).toBeNull();
        expect(screen.getByTestId("tool-inputs-grossPay")).toHaveDisplayValue("39,000");
        await open("pay-rise-options");
        // No pension (the example's method is none, so there is no amount field) and no loan.
        expect(screen.queryByTestId("tool-inputs-pensionAmount")).toBeNull();
        expect(screen.getByTestId("pay-rise-loan-plan2")).toHaveProp("accessibilityState", {
          checked: false,
          busy: false,
          disabled: false,
        });
        // Web's example, £39,000 with no loan and no pension: 1,000 - 200 - 80 = £720.
        expect(headline()).toHaveTextContent("£720");
      },
    );

    it("seeds at the input limits are used: £150,000 at 20% seeds £30,000 of pension", async () => {
      await show({ ...SAVED, salary: 150_000, pensionPercent: 20 });
      expect(screen.getByTestId("pay-rise-from-pay")).toBeTruthy();
      expect(screen.getByTestId("tool-inputs-grossPay")).toHaveDisplayValue("150,000");
      await open("pay-rise-options");
      expect(screen.getByTestId("tool-inputs-pensionAmount")).toHaveDisplayValue("30,000");
    });

    it("changes no saved figure and sends no request while typed into", async () => {
      const before = structuredClone(SAVED);
      await show(SAVED);
      await retype("tool-inputs-grossPay", "60000");
      await open("pay-rise-options");
      await retype("tool-inputs-pensionAmount", "0");
      await fireEvent.press(screen.getByTestId("pay-rise-loan-plan2"));
      // By hand, with no pension and no loan at £60,000: £580.
      expect(headline()).toHaveTextContent("£580");
      jest.advanceTimersByTime(2000);
      expect(SAVED).toEqual(before);
      expect(fetchSpy).toHaveBeenCalledTimes(0);
    });

    it("a saved plan with no threshold for the year is left out, and the line says so", async () => {
      jest.setSystemTime(LATER);
      await show({
        ...SAVED,
        salary: 39_000,
        pensionPercent: 0,
        studentLoanPlans: ["PLAN_1"],
        taxYear: "2027/28",
      });
      expect(screen.getByTestId("pay-rise-loan-left-out")).toHaveTextContent(
        "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.",
      );
      // By hand: Plan 1 is left out, so £39,000 is as web's example: 1,000 - 200 - 80 = £720.
      expect(headline()).toHaveTextContent("£720");
    });

    it("Scottish saved pay in a year with no Scottish rates: the refusal line alone", async () => {
      jest.setSystemTime(LATER);
      await show({ ...SAVED, taxRegion: "SCOTLAND", taxYear: "2027/28" });
      expect(screen.getByTestId("calculator-refusal")).toHaveTextContent(
        "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
      );
      expect(screen.queryByTestId("tool-outcome")).toBeNull();
    });
  });

  /**
   * The household's answer (E34 C6), web's cases. By hand, 2026/27, £70,000, England, no pension,
   * one child: the next £1,000 is taxed 40% (£400) and 2% NI (£20). Child Benefit is 27.05 x 53 =
   * 1,433.65, so £1,433; the charge goes from 50% (£716) to 55% (£788), £72 more. With the charge on
   * the person: 1,000 - 400 - 20 - 72 = £508. With it on the other member: £580.
   */
  describe("with the household's Child Benefit answer (E34 C6)", () => {
    const FALLS_ON_YOU = "Any Child Benefit charge falls on you, so it is included.";
    const ALWAYS = [
      "Uses saved salaries, checked at most once every 30 days, not the change you are trying here.",
      "This applies if you are married or civil partners and not separated, or living together as a couple.",
    ];
    it.each([null, undefined])("no answer (%s): the charge is included, no line", async (none) => {
      await showWith(none);
      expect(headline()).toHaveTextContent("£508");
      expect(note()).toBeNull();
      await open("pay-rise-assumptions");
      expect(
        screen.getByText(
          "The Child Benefit charge assumes you are the higher earner in your household.",
        ),
      ).toBeOnTheScreen();
    });

    it("'you': the charge falls on the person, included, and the lines say so", async () => {
      await showWith("you");
      expect(headline()).toHaveTextContent("£508");
      expect(note()).toHaveTextContent(
        ["Based on both saved incomes, any Child Benefit charge falls on you.", ...ALWAYS].join(""),
      );
      expect(screen.queryByRole("switch", { name: "I claim it" })).toBeNull();
      await open("pay-rise-deductions");
      expect(deduction("hicbc")).toHaveProp("accessibilityLabel", "Child Benefit charge, £72");
      await open("pay-rise-assumptions");
      expect(screen.getByText(FALLS_ON_YOU)).toBeOnTheScreen();
      expect(screen.queryByText(/higher earner/)).toBeNull();
    });

    it("'other': the charge falls on the other member, left out of figures and workings", async () => {
      await showWith("other");
      expect(headline()).toHaveTextContent("£580");
      expect(note()).toHaveTextContent(
        [
          "Based on both saved incomes, the Child Benefit charge falls on the other member, so it is not included.",
          ...ALWAYS,
        ].join(""),
      );
      await open("pay-rise-deductions");
      expect(screen.queryByTestId("pay-rise-deductions-list-row-hicbc")).toBeNull();
      await open("pay-rise-assumptions");
      expect(
        screen.getByText(
          "The Child Benefit charge would fall on your partner, so it is not included.",
        ),
      ).toBeOnTheScreen();
    });

    it("'equal': the charge follows the I claim it switch, off to start, and sends nothing", async () => {
      await showWith("equal");
      expect(headline()).toHaveTextContent("£580");
      expect(
        screen.getByText(
          "Your saved incomes are equal, so the charge falls on whoever claims Child Benefit.",
        ),
      ).toBeOnTheScreen();
      for (const line of ALWAYS) {
        expect(screen.getByText(line)).toBeOnTheScreen();
      }
      await fireEvent.press(screen.getByRole("switch", { name: "I claim it" }));
      expect(headline()).toHaveTextContent("£508");
      // Equal incomes: the workings never call either person the higher earner.
      await open("pay-rise-assumptions");
      expect(screen.getByText(FALLS_ON_YOU)).toBeOnTheScreen();
      expect(screen.queryByText(/higher earner/)).toBeNull();
      await fireEvent.press(screen.getByRole("switch", { name: "I claim it" }));
      expect(headline()).toHaveTextContent("£580");
      expect(fetchSpy).toHaveBeenCalledTimes(0);
    });
  });

  it("shows at most three figures in its first view, with every drawer closed", async () => {
    await show();
    const values = screen.queryAllByTestId(/^tool-outcome-(headline|supporting-\d)-(figure|text)$/);
    expect(values).toHaveLength(1);
    expect(screen.queryByTestId("pay-rise-deductions-list")).toBeNull();
    expect(screen.queryByTestId("tool-inputs-pensionAmount")).toBeNull();
  });

  it("sends no request while typed into", async () => {
    await show();
    for (const field of screen.getAllByTestId(/^tool-inputs-[a-zA-Z]+$/)) {
      await user().type(field, "5");
    }
    jest.advanceTimersByTime(2000);
    expect(fetchSpy).toHaveBeenCalledTimes(0);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("no danger or warning colour in %s", async (scheme, set) => {
    for (const now of [NOW, LATER]) {
      jest.setSystemTime(now);
      await show(undefined, scheme);
      const json = treeText();
      for (const token of [
        "status.danger.text",
        "status.danger.solid",
        "status.danger.bg",
        "status.warning.text",
        "status.warning.solid",
        "status.warning.bg",
      ] as const) {
        expect([token, json.includes(JSON.stringify(set.colors[token]))]).toEqual([token, false]);
      }
    }
  });
});
