import { TAX_TRAP_MORE } from "@flump/copy/calculators";
import {
  STUDENT_LOAN_PAYMENT_LINES,
  STUDENT_LOAN_PENSION,
  STUDENT_LOAN_PENSION_LINES,
} from "@flump/copy/studentLoanPension";
import { dark, light } from "@flump/tokens/native";
import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, Linking } from "react-native";
import { SETTLE_MS } from "../../components/ToolOutcome/ToolOutcome";
import { findTool, TOOL_ITEMS } from "../../navigation/toolItems";
import type { ToolSlug } from "../../navigation/toolItems";
import { ThemeProvider } from "../../theme/ThemeProvider/ThemeProvider";
import { Calculator } from "./Calculator";

/**
 * The tax tools (E12 S14 PR C): student loan, Section 24, income above £100,000, and student loan
 * or pension (closed to people until its switch opens, so shown here by its slug). The
 * clock is web's characterisation run's (2026/27, confirmed rates); `LATER` is a day in 2027/28,
 * whose rates are provisional and which has no Plan 1 threshold and no Scottish rates yet.
 */
const NOW = new Date("2026-12-04T12:00:00Z");
const LATER = new Date("2027-06-01T12:00:00Z");

const STUDENT_LOAN = "uk-student-loan-overpay-or-invest-calculator";
const SECTION24 = "section-24-landlord-tax-calculator";
const TAX_TRAP = "uk-100k-tax-trap-calculator";
const LOAN_OR_PENSION = "student-loan-or-pension-calculator";
const TAX_TOOLS: ReadonlyArray<ToolSlug> = [STUDENT_LOAN, SECTION24, TAX_TRAP, LOAN_OR_PENSION];

const UNVERIFIED =
  "Unverified estimate. These tax figures have not yet been checked and signed off. Check them with HMRC before you rely on them.";

async function show(slug: ToolSlug, scheme: "light" | "dark" = "light") {
  // No ApiProvider and no ShellContext: a tool that read anything would throw here.
  await render(
    <ThemeProvider scheme={scheme}>
      <Calculator
        slug={slug}
        guide={{ url: `https://app.test.invalid/tools/${slug}`, exact: true }}
      />
    </ThemeProvider>,
  );
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

/** Replaces a field's text, as a person clearing it and typing. */
async function retype(testID: string, text: string) {
  const u = user();
  await u.clear(screen.getByTestId(testID));
  if (text) {
    await u.type(screen.getByTestId(testID), text);
  }
}

/** Opens a drawer by its toggle. */
const open = (testID: string) => fireEvent.press(screen.getByTestId(`${testID}-toggle`));

/** Picks an option from a select row (fireEvent: the test renderer cannot draw the ripple). */
async function choose(testID: string, value: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await fireEvent.press(screen.getByTestId(`${testID}-option-${value}`));
}

const figure = (testID: string) => screen.getByTestId(`tool-outcome-${testID}-figure`);
const words = (testID: string) => screen.getByTestId(`tool-outcome-${testID}-text`);
const notice = () => screen.getByTestId("projection-notice");
/** One line of the tax trap's before and after list. */
const row = (id: string) => screen.getByTestId(`tax-trap-facts-row-${id}`);

/** One line of a side of the student loan or pension tool. */
const side = (id: "loan" | "pension", rowId: string) =>
  screen.getByTestId(`loan-pension-${id}-row-${rowId}`);

/** The rendered tree as text, with the theme object (which refers back to itself) cut. */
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

describe("Calculator: the tax tools", () => {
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

  describe("student loan or pension", () => {
    it("is in no list and has no page while its switch is off", () => {
      expect(TOOL_ITEMS.map((tool) => tool.slug)).not.toContain(LOAN_OR_PENSION);
      expect(findTool(LOAN_OR_PENSION)).toBeUndefined();
    });

    it("the worked example, both sides in the same rows", async () => {
      await show(LOAN_OR_PENSION);
      expect(figure("headline")).toHaveTextContent("£1,200");
      // 1,200 / (1 - 0.20 - 0.08 - 0.09) = 1,904.76. Repaid: 8,615 x 9% = 775.35, or 603.92.
      expect(side("loan", "extraToLoan")).toHaveTextContent("Extra paid to the loan£1,200");
      expect(side("loan", "repaidFromPay")).toHaveTextContent("Loan repaid from pay£775");
      expect(side("loan", "intoPension")).toHaveTextContent("Paid into a pension£0");
      expect(side("loan", "loanLeft")).toHaveTextContent(/£43,025$/);
      expect(side("pension", "extraToLoan")).toHaveTextContent("Extra paid to the loan£0");
      expect(side("pension", "repaidFromPay")).toHaveTextContent("Loan repaid from pay£604");
      expect(side("pension", "intoPension")).toHaveTextContent("Paid into a pension£1,905");
      expect(side("pension", "loanLeft")).toHaveTextContent(/£44,396$/);
      for (const line of [...STUDENT_LOAN_PAYMENT_LINES, ...STUDENT_LOAN_PENSION_LINES]) {
        expect(screen.getByText(line)).toBeOnTheScreen();
      }
    });

    it("adds the postgraduate loan, and hides that switch when it is the plan", async () => {
      await show(LOAN_OR_PENSION);
      await fireEvent(screen.getByTestId("loan-pension-postgrad"), "valueChange", true);
      // 17,000 x 6% = 1,020; 1,200 / 0.57 = 2,105.26, so 893.68.
      expect(side("loan", "postgradRepaidFromPay")).toHaveTextContent(/£1,020$/);
      expect(side("pension", "postgradRepaidFromPay")).toHaveTextContent(/£894$/);
      await choose("loan-pension-plan", "postgrad");
      expect(screen.queryByTestId("loan-pension-postgrad")).toBeNull();
    });

    it("one line, and no figure or notice, when nothing is owed", async () => {
      await show(LOAN_OR_PENSION);
      await retype("tool-inputs-balance", "0");
      expect(screen.getByTestId("calculator-refusal")).toHaveTextContent(
        STUDENT_LOAN_PENSION.nothingOwed,
      );
      expect(screen.queryByTestId("loan-pension-loan")).toBeNull();
      expect(screen.queryByTestId("projection-notice")).toBeNull();
    });

    it.each(["salary", "balance", "monthly"])("asks for a cleared %s, never £0", async (key) => {
      await show(LOAN_OR_PENSION);
      await retype(`tool-inputs-${key}`, "");
      expect(screen.getByTestId("calculator-refusal")).toHaveTextContent(
        STUDENT_LOAN_PENSION.needsFigures,
      );
      expect(screen.queryByTestId("loan-pension-loan")).toBeNull();
    });
  });

  describe("income above £100,000: benefits and Gift Aid", () => {
    it("counts both, and shows where adjusted net income is £100,000", async () => {
      await show(TAX_TRAP);
      await open("tax-trap-more");
      await retype("tool-inputs-taxableBenefits", "5000");
      await retype("tool-inputs-giftAid", "800");
      await open("tax-trap-details");
      // 115,000 + 5,000 - 800 x 1.25 = 119,000; less 10,000 = 109,000.
      expect(row("share")).toHaveTextContent(/8\.7%/);
      expect(screen.getByText("Adjusted net income")).toBeOnTheScreen();
      expect(screen.getByText("£119,000")).toBeOnTheScreen();
      // 19,000 / 115,000 = 16.52%, rounded up; take-home 71,657.40 - 64,437.40 = 7,220.
      expect(screen.getByTestId("tax-trap-reach-row-contribution")).toHaveTextContent(/£19,000$/);
      expect(screen.getByTestId("tax-trap-reach-row-share")).toHaveTextContent(/16\.6%$/);
      expect(screen.getByTestId("tax-trap-reach-row-takeHome")).toHaveTextContent(/£7,220$/);
      expect(screen.getByText(TAX_TRAP_MORE.benefitsWorking)).toBeOnTheScreen();
    });

    it("one line in place of the list at or below £100,000", async () => {
      await show(TAX_TRAP);
      await retype("tool-inputs-grossIncome", "90000");
      await open("tax-trap-details");
      expect(screen.getByTestId("tax-trap-reach")).toHaveTextContent(
        "With no pension contribution, adjusted net income is an estimated £90,000. That is not above £100,000.",
      );
    });

    it("one line, read out, and no figure when the tax is more than the pay left", async () => {
      const announce = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation(() => {});
      announce.mockClear();
      await show(TAX_TRAP);
      await open("tax-trap-more");
      await retype("tool-inputs-taxableBenefits", "30000");
      await retype("tool-inputs-grossIncome", "10000");
      const line =
        "With these benefits, Income Tax and National Insurance come to more than the pay left after the contribution, so there is no estimate.";
      expect(screen.getByTestId("calculator-refusal")).toHaveTextContent(line);
      expect(screen.queryByTestId("tool-outcome")).toBeNull();
      expect(screen.queryByTestId("projection-notice")).toBeNull();
      await act(async () => jest.advanceTimersByTime(SETTLE_MS));
      expect(announce).toHaveBeenLastCalledWith(line);
    });
  });

  describe("UK student loan", () => {
    it("web's example: Plan 2, £38,000 salary, £45,000 owed", async () => {
      await show(STUDENT_LOAN);
      // By hand (2026/27 Plan 2: 9% above £29,385): 38,000 - 29,385 = 8,615; x 9% = £775.35 a
      // year; / 12 = £64.61, shown £65. Interest at 5.2% on 45,000 is £2,340 a year, more than is
      // repaid, so the balance is not paid off and is written off after Plan 2's 30 years.
      expect(words("headline")).toHaveTextContent("Written off after 30 years");
      expect(
        screen.getByText(
          "Estimate: repayments at this salary do not pay off the balance, so the rest is written off then.",
        ),
      ).toBeOnTheScreen();
      expect(figure("supporting-0")).toHaveTextContent("£65");
      await open("student-loan-explainer");
      expect(
        screen.getByText(
          "Repayments on this plan are 9% of pay above £29,385 a year. This estimate assumes your salary stays the same, interest stays at 5.2% a year (the rate set for 1 September 2026 to 31 August 2027) and the loan has its full 30 years left.",
        ),
      ).toBeOnTheScreen();
      expect(notice()).toHaveTextContent(/^Guidance, not advice\./);
    });

    it("a salary that clears the balance first: paid off before write-off", async () => {
      await show(STUDENT_LOAN);
      await retype("tool-inputs-salary", "90000");
      await retype("tool-inputs-balance", "10000");
      // By hand: 90,000 - 29,385 = 60,615; x 9% = £5,455.35 a year, / 12 = £454.61, shown £455.
      // That clears £10,000 (interest £650 a year) in about two years, well before 30.
      expect(words("headline")).toHaveTextContent("Paid off before write-off");
      expect(figure("supporting-0")).toHaveTextContent("£455");
    });

    it("no balance: the engine's words, not a write-off", async () => {
      await show(STUDENT_LOAN);
      await retype("tool-inputs-balance", "0");
      expect(words("headline")).toHaveTextContent("No balance to repay");
      expect(screen.getByText("There is no balance left to repay.")).toBeOnTheScreen();
    });

    it("a salary over £200,000 is held at £200,000", async () => {
      await show(STUDENT_LOAN);
      await retype("tool-inputs-salary", "250000");
      expect(screen.getByTestId("tool-inputs-salary")).toHaveDisplayValue("200,000");
      // By hand: 200,000 - 29,385 = 170,615; x 9% = £15,355.35 a year, / 12 = £1,279.61, £1,280.
      expect(figure("supporting-0")).toHaveTextContent("£1,280");
    });

    it("a plan with no threshold for the year shows the engine's line alone, never £0", async () => {
      jest.setSystemTime(LATER);
      await show(STUDENT_LOAN);
      expect(screen.getByTestId("tool-outcome")).toBeOnTheScreen();
      await choose("student-loan-plan", "plan1");
      expect(screen.getByTestId("calculator-refusal")).toHaveTextContent(
        "The 2027/28 repayment threshold for this student loan plan is not published yet, so there is no estimate for this year.",
      );
      expect(screen.queryByTestId("tool-outcome")).toBeNull();
      expect(screen.queryByText(/£/)).toBeNull();
      expect(screen.queryByTestId("projection-notice")).toBeNull();
      expect(screen.queryByTestId("student-loan-explainer")).toBeNull();
    });

    it("reads the result once the inputs settle, and nothing on arrival", async () => {
      const announce = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation(() => {});
      announce.mockClear();
      await show(STUDENT_LOAN);
      await act(async () => jest.advanceTimersByTime(SETTLE_MS * 2));
      expect(announce).not.toHaveBeenCalled();
      await retype("tool-inputs-salary", "90000");
      await act(async () => jest.advanceTimersByTime(SETTLE_MS));
      // By hand: as above, £454.61 a month shown £455, £5,455.35 a year shown £5,455.
      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).toHaveBeenCalledWith(
        "Illustration: estimated repayment £455 a month, £5,455 a year",
      );
    });
  });

  describe("Section 24", () => {
    it("web's example: £18,000 rent, £8,000 interest, £2,000 costs, £60,000 other income", async () => {
      await show(SECTION24);
      // By hand (2026/27, England rates): profit before interest 18,000 - 2,000 = 16,000, all in
      // the 40% band above £60,000 of other income: 6,400. Credit: 20% of the least of interest
      // 8,000, profit 16,000 and income above the Personal Allowance 63,430 = 1,600. Tax
      // 6,400 - 1,600 = £4,800 (the £1,000 allowance instead gives 17,000 x 40% = 6,800, more).
      // Cash: 18,000 - 2,000 - 8,000 - 4,800 = £3,200. Share: 4,800 / 16,000 = 30%.
      expect(figure("headline")).toHaveTextContent("£4,800");
      expect(figure("supporting-0")).toHaveTextContent("£3,200");
      expect(figure("supporting-1")).toHaveTextContent("30%");
      expect(screen.queryByTestId("section-24-carried-forward")).toBeNull();
      expect(notice()).toHaveTextContent(
        new RegExp(`^${UNVERIFIED.replaceAll(".", String.raw`\.`)} `),
      );
    });

    it("a cash loss shows a minus sign in the default ink, with the carried forward line", async () => {
      await show(SECTION24);
      await retype("tool-inputs-rentalIncome", "12000");
      await retype("tool-inputs-mortgageInterest", "15000");
      await open("section-24-costs");
      await retype("section-24-costs-inputs-allowableExpenses", "1000");
      // By hand: profit 12,000 - 1,000 = 11,000 at 40% = 4,400. Credit: 20% of the least of
      // 15,000, 11,000 and 63,430 = 2,200. Tax 4,400 - 2,200 = £2,200. Cash: 12,000 - 1,000 -
      // 15,000 - 2,200 = -£6,200. Share 2,200 / 11,000 = 20%. Unused: 15,000 - 11,000 = £4,000.
      expect(figure("headline")).toHaveTextContent("£2,200");
      expect(figure("supporting-0")).toHaveTextContent("-£6,200");
      expect(figure("supporting-0")).toHaveStyle({ color: light.colors["text.primary"] });
      expect(figure("supporting-1")).toHaveTextContent("20%");
      expect(screen.getByTestId("section-24-carried-forward")).toHaveTextContent(
        "£4,000 of mortgage interest could not be used this year. It carries forward to next year.",
      );
    });

    it("interest over £50,000 is held at £50,000", async () => {
      await show(SECTION24);
      await retype("tool-inputs-mortgageInterest", "60000");
      expect(screen.getByTestId("tool-inputs-mortgageInterest")).toHaveDisplayValue("50,000");
      // By hand: tax 6,400 less 20% of the least of 50,000, 16,000 and 63,430 (3,200) = £3,200.
      // Cash: 18,000 - 2,000 - 50,000 - 3,200 = -£37,200. Unused 50,000 - 16,000 = £34,000.
      expect(figure("headline")).toHaveTextContent("£3,200");
      expect(figure("supporting-0")).toHaveTextContent("-£37,200");
      expect(screen.getByTestId("section-24-carried-forward")).toHaveTextContent(/^£34,000 of/);
    });

    it("reads the result once the inputs settle, minus sign and all", async () => {
      const announce = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation(() => {});
      announce.mockClear();
      await show(SECTION24);
      await retype("tool-inputs-mortgageInterest", "60000");
      await act(async () => jest.advanceTimersByTime(SETTLE_MS));
      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).toHaveBeenCalledWith(
        "Illustration: estimated tax on rental income £3,200 a year. Estimated cash left -£37,200 a year.",
      );
    });
  });

  describe("income above £100,000", () => {
    it("web's example: £115,000 pay, £10,000 contribution, England rates", async () => {
      await show(TAX_TRAP);
      // By hand (2026/27): the Personal Allowance before is 12,570 - (115,000 - 100,000) / 2 =
      // 5,070; with 10,000 sacrificed, adjusted net income is 105,000 and it is 12,570 - 2,500 =
      // 10,070. Taxable income falls by 10,000 + 5,000 = 15,000, all at 40%: Income Tax -6,000.
      // NI above the upper limit at 2%: -200. Tax and NI down £6,200; take-home down
      // 10,000 - 6,200 = £3,800.
      expect(screen.getByText("Estimated reduction in take-home pay")).toBeOnTheScreen();
      expect(figure("headline")).toHaveTextContent("£3,800");
      expect(
        screen.getByText("Estimated reduction in Income Tax and National Insurance"),
      ).toBeOnTheScreen();
      expect(figure("supporting-0")).toHaveTextContent("£6,200");
      expect(screen.getByTestId("tax-trap-year")).toHaveTextContent("As at tax year 2026/27");
      // Confirmed rates for the calendar year: no banner, and no "Unverified estimate" lead.
      expect(screen.queryByTestId("tax-rates-status-banner")).toBeNull();
      expect(notice()).toHaveTextContent(/^Guidance, not advice\./);
    });

    it("Show details: the before and after figures, the taper and the childcare line", async () => {
      await show(TAX_TRAP);
      await open("tax-trap-details");
      expect(screen.getByTestId("tax-trap-fact-line")).toHaveTextContent(
        /^Above £100,000 of adjusted net income, the Personal Allowance goes down/,
      );
      // By hand: as above, adjusted net income 115,000 then 105,000; allowance 5,070 then 10,070;
      // take-home 115,000 - 36,432 tax - 4,310.60 NI = 74,257.40 (£74,257), less 3,800 = 70,457.40.
      // The next £1,000 loses 40% tax, 20% (500 of allowance lost x 40%) and 2% NI: 62% both times.
      // (Tax: 109,930 taxable; 37,700 x 20% = 7,540 plus 72,230 x 40% = 28,892, 36,432. NI: 8% of
      // 50,270 - 12,570 = 3,016, plus 2% of 115,000 - 50,270 = 1,294.60, 4,310.60.)
      expect(row("ani")).toHaveProp(
        "accessibilityLabel",
        "Adjusted net income, Before £115,000, With this contribution £105,000",
      );
      expect(row("pa")).toHaveProp(
        "accessibilityLabel",
        "Personal Allowance, Before £5,070, With this contribution £10,070",
      );
      expect(row("takeHome")).toHaveProp(
        "accessibilityLabel",
        "Take-home pay a year, Before £74,257, With this contribution £70,457",
      );
      expect(row("next")).toHaveProp(
        "accessibilityLabel",
        "Share deducted from the next £1,000, Before 62%, With this contribution 62%",
      );
      // The taper runs from £100,000 to 100,000 + 2 x 12,570 = £125,140.
      expect(screen.getByTestId("tax-trap-taper-note")).toHaveTextContent(
        /Taper: adjusted net income from £100,000 to £125,140\.$/,
      );
      expect(screen.getByTestId("tax-trap-childcare-status")).toHaveTextContent(
        "With this contribution, adjusted net income is an estimated £105,000: over £100,000.",
      );
      expect(
        screen.getByText("The pension contribution is modelled as salary sacrifice."),
      ).toBeOnTheScreen();
      await user().press(screen.getByRole("link", { name: "Childcare rules on GOV.UK" }));
      expect(Linking.openURL).toHaveBeenCalledWith("https://www.gov.uk/tax-free-childcare");
    });

    it("the contribution is held at the £60,000 input ceiling, and at the pay below it", async () => {
      await show(TAX_TRAP);
      await retype("tool-inputs-contribution", "70000");
      expect(screen.getByTestId("tool-inputs-contribution")).toHaveDisplayValue("60,000");
      await retype("tool-inputs-grossIncome", "8000");
      // The pay is now lower than the contribution: it is held at the pay, as web's slider.
      expect(screen.getByTestId("tool-inputs-contribution")).toHaveDisplayValue("8,000");
    });

    it("with no contribution: £0 under a change label and web's no-contribution lines", async () => {
      await show(TAX_TRAP);
      await retype("tool-inputs-contribution", "");
      expect(screen.getByTestId("tool-inputs-contribution")).toHaveDisplayValue("");
      expect(screen.getByText("Estimated change in take-home pay")).toBeOnTheScreen();
      expect(figure("headline")).toHaveTextContent("£0");
      expect(
        screen.getByText("With no pension contribution, take-home pay stays the same."),
      ).toBeOnTheScreen();
      expect(
        screen.getByText("With no pension contribution, these stay the same."),
      ).toBeOnTheScreen();
    });

    it("Scotland in a year with no Scottish rates shows the refusal line alone, never £0", async () => {
      jest.setSystemTime(LATER);
      await show(TAX_TRAP);
      await choose("tax-trap-region", "SCOTLAND");
      expect(screen.getByTestId("calculator-refusal")).toHaveTextContent(
        "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
      );
      expect(screen.getByTestId("tax-trap-year")).toHaveTextContent("As at tax year 2027/28");
      expect(screen.queryByTestId("tool-outcome")).toBeNull();
      expect(screen.queryByTestId("projection-notice")).toBeNull();
      expect(screen.queryByTestId("tax-trap-details")).toBeNull();
      // The only pounds on screen are the typed ones in their fields.
      expect(screen.queryAllByText(/£/)).toHaveLength(0);
    });

    it("provisional rates: the rates banner and the Unverified estimate lead", async () => {
      jest.setSystemTime(LATER);
      await show(TAX_TRAP);
      expect(screen.getByTestId("tax-rates-status-banner")).toHaveTextContent(
        "2027/28 rates are provisional: announced but not yet confirmed. Figures may change.",
      );
      expect(notice()).toHaveTextContent(
        new RegExp(`^${UNVERIFIED.replaceAll(".", String.raw`\.`)} `),
      );
      expect(screen.getAllByTestId("projection-notice")).toHaveLength(1);
    });

    it("reads the result once the inputs settle, and nothing with no contribution", async () => {
      const announce = jest
        .spyOn(AccessibilityInfo, "announceForAccessibility")
        .mockImplementation(() => {});
      announce.mockClear();
      await show(TAX_TRAP);
      await retype("tool-inputs-contribution", "20000");
      await act(async () => jest.advanceTimersByTime(SETTLE_MS));
      // By hand: adjusted net income 95,000, under the taper, so the allowance is the full
      // 12,570 (up 7,500 from 5,070). Taxable income falls 20,000 + 7,500 = 27,500 at 40% =
      // 11,000; NI 2% x 20,000 = 400. Take-home falls 20,000 - 11,400 = £8,600.
      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).toHaveBeenCalledWith(
        "An extra £20,000 a year into your pension would lower take-home by an estimated £8,600, and £20,000 would reach your pension.",
      );
      await retype("tool-inputs-contribution", "0");
      await act(async () => jest.advanceTimersByTime(SETTLE_MS * 2));
      expect(announce).toHaveBeenCalledTimes(1);
    });
  });

  it.each(TAX_TOOLS)("%s shows at most three figures in its first view", async (slug) => {
    await show(slug);
    const values = screen.queryAllByTestId(/^tool-outcome-(headline|supporting-\d)-(figure|text)$/);
    expect(values.length).toBeGreaterThan(0);
    expect(values.length).toBeLessThanOrEqual(3);
    // Every drawer starts closed: none of their words show.
    expect(
      screen.queryByText(/^Repayments on this plan|^Mortgage interest is not|^Above £100,000/),
    ).toBeNull();
    expect(screen.queryByTestId("tax-trap-facts")).toBeNull();
  });

  it.each(TAX_TOOLS)("%s sends no request while typed into", async (slug) => {
    await show(slug);
    const fields = screen.getAllByTestId(/^tool-inputs-[a-zA-Z]+$/);
    expect(fields.length).toBeGreaterThan(1);
    for (const field of fields) {
      await user().type(field, "5");
    }
    jest.advanceTimersByTime(2000);
    expect(fetchSpy).toHaveBeenCalledTimes(0);
  });

  it.each([
    ["light", light],
    ["dark", dark],
  ] as const)("no danger or warning colour on any tax tool in %s", async (scheme, set) => {
    for (const now of [NOW, LATER]) {
      jest.setSystemTime(now);
      for (const slug of TAX_TOOLS) {
        await show(slug, scheme);
        const json = treeText();
        for (const token of [
          "status.danger.text",
          "status.danger.solid",
          "status.danger.bg",
          "status.warning.text",
          "status.warning.solid",
          "status.warning.bg",
        ] as const) {
          expect([slug, token, json.includes(JSON.stringify(set.colors[token]))]).toEqual([
            slug,
            token,
            false,
          ]);
        }
      }
    }
  });
});
