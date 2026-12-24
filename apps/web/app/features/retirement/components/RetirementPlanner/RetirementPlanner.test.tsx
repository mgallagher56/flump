import { RetirementPlanResponse } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { ASSUMPTIONS, PLAN_DETAILS, ZONE } from "@flump/copy/retirement";
import type { BuildRetirementPlanInputArgs, RetirementSavedPlanInput } from "@flump/finance-engine";
import { MAX_CONTRIBUTION_PERCENT } from "@flump/finance-engine";
import { PLAN_TO_AGE_LABEL } from "@flump/finance-engine/retirement";
import { MONEYHELPER_PENSIONS_URL, SECTION_OPEN_STORAGE_KEY } from "@repo/ui";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { RolloutFeaturesContext } from "~/hooks/useRolloutFeatures";
import { retirementPlanUnsavedFixture } from "~/test/fixtures/contractResponses";
import { retirementArgsFromLoader } from "../../retirementInput";
import { RetirementPlanner } from "./RetirementPlanner";
import type { RetirementPlannerProps } from "./RetirementPlanner";

// Router links as plain anchors, so their targets can be checked.
vi.mock("react-router", async () => {
  const actual = await vi.importActual<typeof import("react-router")>("react-router");
  return {
    ...actual,
    Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
      <a href={to}>{children}</a>
    ),
  };
});

const NOW = new Date("2026-11-17T12:00:00Z");

// Real growth 0% (2% growth, 2% inflation) so every figure can be worked out by hand.
const plan: RetirementSavedPlanInput = {
  retirementAge: 60,
  planToAge: 80,
  target: { kind: "typed", yearlyAmount: 20_000 },
  housingOverride: null,
  statePensionAge: 67,
  statePensionAnnualForecastGbp: 11_000,
  statePensionQualifyingYears: null,
  growthRates: { lower: 0.02, middle: 0.02, higher: 0.02 },
  inflationRate: 0.02,
  cashSavingsNominalRate: 0.02,
  realRentGrowthRate: 0,
  excludedAccountIds: [],
};

const planArgs: BuildRetirementPlanInputArgs = {
  plan,
  birthYear: 1966, // 60 in 2026
  now: NOW,
  housingStatus: "own_outright",
  accounts: [
    { id: "pen", name: "Workplace pension", type: "Pension", balance: 100_000 },
    { id: "isa", name: "Stocks ISA", type: "ISA", balance: 0 },
    { id: "home", name: "Home", type: "Property", balance: 300_000 },
  ],
  budgetEntries: [
    {
      id: "33333333-3333-4333-8333-333333333333",
      category: "essentials",
      name: "Groceries",
      amount: 500,
      frequency: "monthly",
      isIncome: false,
      isEssential: true,
    },
  ],
};

const DETAILS = "Your plan details";

/**
 * Renders the planner with "Your plan details" and the what-if opened: the details start closed to
 * their summary once the saved plan makes an estimate (choice E), and the what-if starts closed.
 */
const ZONE_SHOW = "Show estimate: change your plan";

const renderPlanner = (
  props: Partial<RetirementPlannerProps> = {},
  { openDetails = true, openZone = true } = {},
) => {
  const result = render(
    <MemoryRouter>
      <RetirementPlanner planArgs={planArgs} accountDetails={[]} {...props} />
    </MemoryRouter>,
  );
  const toggle = screen.queryByRole("button", { name: DETAILS });
  if (openDetails && toggle?.getAttribute("aria-expanded") === "false") {
    fireEvent.click(toggle);
  }
  const zone = screen.queryByRole("button", { name: ZONE_SHOW });
  if (openZone && zone) {
    fireEvent.click(zone);
  }
  return result;
};

const hero = () => screen.getByTestId("hero-figure");

const outcomeText = () => document.getElementById("retirement-scenario-outcome")?.textContent ?? "";
const periodChoice = () => screen.queryByRole("group", { name: "Show figures" });
const plannerWith = (features: Array<FeatureKey> | null, args = planArgs) => (
  <MemoryRouter>
    <RolloutFeaturesContext.Provider value={features}>
      <RetirementPlanner planArgs={args} accountDetails={[]} />
    </RolloutFeaturesContext.Provider>
  </MemoryRouter>
);
const renderWith = (features: Array<FeatureKey> | null, args = planArgs) =>
  render(plannerWith(features, args));

/** The year by year table's age cells. */
const yearCells = () => screen.getAllByRole("cell", { name: /^\d\d$/ });

describe("RetirementPlanner", () => {
  beforeEach(() => {
    window.localStorage.removeItem(SECTION_OPEN_STORAGE_KEY);
  });

  it("puts the plan details first, closed to their summary, and the what-if closed below", () => {
    renderPlanner({}, { openDetails: false, openZone: false });
    const details = screen.getByRole("button", { name: DETAILS });
    expect(details.getAttribute("aria-expanded")).toBe("false");
    // The summary is the saved plan's own words: retirement age, Until age and the typed target.
    expect(
      screen.getByText("Retirement age 60. Until age 80. Target £20,000 a year."),
    ).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "Typed figure" })).toBeNull();
    // The what-if, titled "Estimate a change", sits under the details, closed to its summary.
    const zoneHeading = screen.getByRole("heading", { name: "Estimate a change" });
    expect(
      details.compareDocumentPosition(zoneHeading) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Starting from your saved plan: retiring at 60, money lasting until age 80.",
      ),
    ).toBeTruthy();
    expect(screen.queryByRole("slider", { name: "Retirement age" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: ZONE_SHOW }));
    expect(screen.getByRole("slider", { name: "Retirement age" })).toBeTruthy();
    fireEvent.click(details);
    expect(details.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("radio", { name: "Typed figure" })).toBeTruthy();
  });

  it("opens the plan details from the what-if's Update your details, and moves focus there", async () => {
    renderPlanner({}, { openDetails: false });
    fireEvent.click(screen.getByRole("button", { name: "Update your details" }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("button", { name: DETAILS })),
    );
    expect(screen.getByRole("button", { name: DETAILS }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    expect(screen.getByRole("radio", { name: "Typed figure" })).toBeTruthy();
    // Shown, not remembered: a fresh visit starts closed again.
    expect(window.localStorage.getItem(SECTION_OPEN_STORAGE_KEY)).toBeNull();
  });

  it("opens the plan details when the page starts with a save's message, so it is seen", () => {
    // The route remounts the planner with the new version: the saved plan now makes an estimate.
    renderPlanner({ saveSuccess: "Retirement plan saved." }, { openDetails: false });
    expect(screen.getByRole("button", { name: DETAILS }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    // Roles skip aria-hidden content: the message is in the open section.
    expect(screen.getAllByRole("status").map((el) => el.textContent)).toContain(
      "Retirement plan saved.",
    );
  });

  it("opens the plan details when no saved plan makes an estimate yet", () => {
    renderPlanner({ planArgs: { ...planArgs, plan: null } }, { openDetails: false });
    expect(screen.getByRole("button", { name: DETAILS }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    expect(screen.getByRole("radio", { name: "Typed figure" })).toBeTruthy();
  });

  it("shows no housing cost as an exact £0, not an estimate, and the tracked month in words", () => {
    renderPlanner({
      accountDetails: [{ accountId: "pen", year: 2026, month: 10, value: 100_000 }],
    });
    const housingCard = screen.getByText("Housing in retirement").closest("div")?.parentElement;
    expect(housingCard?.textContent).toMatch(/£0/);
    expect(housingCard?.textContent).not.toMatch(/~£0/);
    expect(screen.getByText(/October 2026: £100,000/)).toBeTruthy();
    expect(screen.queryByText(/2026-10/)).toBeNull();
  });

  it("shows the estimated income from the retirement age, rounded, with the target as the one subline figure", () => {
    const { container } = renderPlanner();
    // Pot £100,000 ÷ 20 years = £5,000 a year from 60.
    expect(within(hero()).getByText("Estimated yearly income from age 60")).toBeTruthy();
    expect(within(hero()).getByText("~£5,000")).toBeTruthy();
    expect(within(hero()).getByText("Your target: £20,000 a year.")).toBeTruthy();
    const copyWithoutLabel = (container.textContent ?? "").replaceAll(PLAN_TO_AGE_LABEL, "");
    expect(copyWithoutLabel).not.toMatch(/\b(should|need|enough|on track|shortfall)\b/i);
  });

  it("shows income from State Pension age as its own row when it differs", () => {
    renderPlanner();
    // After income tax (2026/27, no region saved): 25% of the 5,000 withdrawal is tax-free, so
    // 3,750 + 11,000 = 14,750 is taxed; (14,750 - 12,570) x 20% = 436; 16,000 - 436 = 15,564,
    // rounded to ~£15,600.
    expect(screen.getByText("From State Pension age (67)")).toBeTruthy();
    expect(screen.getByText("~£15,600 a year")).toBeTruthy();
  });

  it("says when pensions join, and the figure from then, when retiring before the minimum age", () => {
    // Born 1986, 40 now, retiring at 50, plan to 97. No real growth: 100,000 over 57 to 97 is
    // 2,500 a year, all under the personal allowance; there are no other savings before that.
    renderPlanner({
      planArgs: {
        ...planArgs,
        birthYear: 1986,
        plan: { ...plan, retirementAge: 50, planToAge: 97 },
      },
    });
    expect(within(hero()).getByText("£0")).toBeTruthy();
    expect(
      screen.getByText(
        "Pensions are counted from age 57, the usual minimum age for taking them. Before then, this estimate counts your other savings and investments only. Estimate from age 57: ~£2,500 a year.",
      ),
    ).toBeTruthy();
    // The what-if's two rows, in the order they start.
    const outcome = screen.getByTestId("retirement-scenario-outcome").textContent ?? "";
    expect(outcome.indexOf("From age 57, with pensions")).toBeGreaterThan(-1);
    expect(outcome.indexOf("From State Pension age (67)")).toBeGreaterThan(
      outcome.indexOf("From age 57, with pensions"),
    );
  });

  describe("figures by the month", () => {
    it("offers no choice while the area is off or not known", () => {
      const { unmount } = renderWith(["retirement"]);
      expect(periodChoice()).toBeNull();
      unmount();
      renderWith(null);
      expect(periodChoice()).toBeNull();
    });

    it("offers no choice without an estimate", () => {
      renderWith(["retirement", "retirementMonthly"], { ...planArgs, plan: null });
      expect(periodChoice()).toBeNull();
    });

    it("starts with the year, changes the saved and what-if figures to a month, and back", () => {
      renderWith(["retirement", "retirementMonthly"]);
      expect(within(hero()).getByText("~£5,000")).toBeTruthy();
      fireEvent.click(screen.getByRole("radio", { name: "A month" }));
      // 5,000 / 12 = 416.67 and 20,000 / 12 = 1,666.67.
      expect(within(hero()).getByText("Estimated monthly income from age 60")).toBeTruthy();
      expect(within(hero()).getByText("~£417")).toBeTruthy();
      expect(
        within(hero()).getByText("Your target: £1,667 a month (£20,000 a year)."),
      ).toBeTruthy();
      expect(
        screen.getByText(/^A month here is one twelfth of the yearly estimate\./),
      ).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: ZONE_SHOW }));
      // 15,564 / 12 = 1,297.
      expect(screen.getByText("~£1,300 a month")).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: /^Assumptions, pots and year by year/ }));
      expect(
        screen.getByText("The figures by growth case and by age are for a whole year."),
      ).toBeTruthy();
      fireEvent.click(screen.getByRole("radio", { name: "A year" }));
      expect(within(hero()).getByText("~£5,000")).toBeTruthy();
      expect(screen.queryByText(/^A month here is one twelfth/)).toBeNull();
    });
  });

  describe("spending that changes with age", () => {
    // Retired at 60 until 80 on £462,000 with no growth: spending £22,000 for ten years then
    // £20,000 for ten takes £420,000, so each year gets 1.1 times its spending.
    const args: BuildRetirementPlanInputArgs = {
      ...planArgs,
      plan: {
        ...plan,
        target: { kind: "typed", yearlyAmount: 22_000 },
        statePensionAge: null,
        spendingSteps: [{ fromAge: 70, yearlyAmount: 20_000 }],
      },
      accounts: [{ id: "isa", name: "Stocks ISA", type: "ISA", balance: 462_000 }],
    };
    const ON: Array<FeatureKey> = ["retirement", "retirementSpendingByAge"];
    const LINE =
      "At age 70: estimate ~£22,000 a year. Your target from age 70: £20,000 a year. Difference at age 70: ~£2,000 a year above your target.";
    const renderForm = (features: Array<FeatureKey> | null, onSavePlan = vi.fn()) => {
      render(
        <MemoryRouter>
          <RolloutFeaturesContext.Provider value={features}>
            <RetirementPlanner planArgs={args} accountDetails={[]} onSavePlan={onSavePlan} />
          </RolloutFeaturesContext.Provider>
        </MemoryRouter>,
      );
      const toggle = screen.getByRole("button", { name: DETAILS });
      if (toggle.getAttribute("aria-expanded") === "false") {
        fireEvent.click(toggle);
      }
      return { onSavePlan, save: () => fireEvent.click(screen.getByText(PLAN_DETAILS.save)) };
    };

    it("counts nothing, shows nothing and saves nothing of them while the area is off", () => {
      for (const features of [["retirement"] satisfies Array<FeatureKey>, null]) {
        const { onSavePlan, save } = renderForm(features);
        expect(within(hero()).getByText("~£23,100")).toBeTruthy();
        expect(screen.queryByText(PLAN_DETAILS.spendingSteps)).toBeNull();
        save();
        expect(onSavePlan.mock.calls[0]?.[0].spendingSteps).toBeUndefined();
        cleanup();
      }
    });

    it("shows the first year, then the change, on the page and in the what-if", () => {
      renderForm(ON);
      expect(within(hero()).getByText("Estimated yearly income at age 60")).toBeTruthy();
      expect(within(hero()).getByText("~£24,200")).toBeTruthy();
      expect(screen.getByText(LINE)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: ZONE_SHOW }));
      expect(screen.getAllByText(LINE)).toHaveLength(2);
    });

    it("adds, checks, removes and saves changes", async () => {
      const { onSavePlan, save } = renderForm(ON);
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: PLAN_DETAILS.addSpendingStep }));
      const second = within(screen.getByRole("group", { name: "Change 2" }));
      expect(document.activeElement).toBe(second.getByLabelText(PLAN_DETAILS.spendingFromAge));
      await user.type(second.getByLabelText(PLAN_DETAILS.spendingFromAge), "65");
      await user.type(second.getByLabelText(PLAN_DETAILS.spendingYearly), "18000");
      save();
      expect(
        screen.getByText("Change 2: enter a later age than the change before it."),
      ).toBeTruthy();
      expect(second.getByText("Enter a later age than the change before it.")).toBeTruthy();
      expect(document.activeElement).toBe(second.getByLabelText(PLAN_DETAILS.spendingFromAge));
      expect(onSavePlan).not.toHaveBeenCalled();
      await user.click(screen.getByRole("button", { name: "Remove change 1" }));
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: PLAN_DETAILS.addSpendingStep }),
      );
      expect(screen.queryByRole("alert")).toBeNull();
      await user.click(screen.getByRole("button", { name: PLAN_DETAILS.addSpendingStep }));
      const added = within(screen.getByRole("group", { name: "Change 2" }));
      await user.type(added.getByLabelText(PLAN_DETAILS.spendingFromAge), "80");
      save();
      expect(document.activeElement).toBe(added.getByLabelText(PLAN_DETAILS.spendingYearly));
      expect(added.getByText("Enter a yearly amount above £0.")).toBeTruthy();
      await user.type(added.getByLabelText(PLAN_DETAILS.spendingYearly), "9000");
      const lastAge = screen.getByLabelText(PLAN_TO_AGE_LABEL);
      await user.clear(lastAge);
      await user.type(lastAge, "80");
      save();
      expect(added.getByRole("alert")).toBeTruthy();
      await user.clear(lastAge);
      await user.type(lastAge, "90");
      expect(screen.queryByRole("alert")).toBeNull();
      await user.click(screen.getByRole("button", { name: "Remove change 2" }));
      // The change left keeps what was typed in it.
      save();
      expect(onSavePlan.mock.calls[0]?.[0].spendingSteps).toEqual([
        { fromAge: 65, yearlyAmount: 18_000 },
      ]);
    });

    it("offers no fourth change, and names housing for a target from budget lines", async () => {
      renderForm(ON);
      const user = userEvent.setup();
      expect(screen.queryByText(/Include housing costs/)).toBeNull();
      await user.click(screen.getByRole("radio", { name: PLAN_DETAILS.budgetTarget }));
      expect(screen.getByText(/Include housing costs in each figure\.$/)).toBeTruthy();
      await user.click(screen.getByRole("button", { name: PLAN_DETAILS.addSpendingStep }));
      await user.click(screen.getByRole("button", { name: PLAN_DETAILS.addSpendingStep }));
      expect(screen.getByRole("group", { name: "Change 3" })).toBeTruthy();
      expect(screen.queryByRole("button", { name: PLAN_DETAILS.addSpendingStep })).toBeNull();
    });
  });

  describe("final salary pensions", () => {
    const args: BuildRetirementPlanInputArgs = {
      ...planArgs,
      plan: {
        ...plan,
        statePensionAge: null,
        finalSalaryPensions: [
          { fromAge: 60, yearlyAmount: 10_000, risesWithPrices: true, paidFromSalary: true },
        ],
      },
      accounts: [{ id: "isa", name: "Stocks ISA", type: "ISA", balance: 0 }],
    };
    const ON: Array<FeatureKey> = ["retirement", "retirementFinalSalary"];
    const renderForm = (features: Array<FeatureKey> | null, onSavePlan = vi.fn()) => {
      render(
        <MemoryRouter>
          <RolloutFeaturesContext.Provider value={features}>
            <RetirementPlanner planArgs={args} accountDetails={[]} onSavePlan={onSavePlan} />
          </RolloutFeaturesContext.Provider>
        </MemoryRouter>,
      );
      const toggle = screen.getByRole("button", { name: DETAILS });
      if (toggle.getAttribute("aria-expanded") === "false") {
        fireEvent.click(toggle);
      }
      return { onSavePlan, save: () => fireEvent.click(screen.getByText(PLAN_DETAILS.save)) };
    };

    it("counts nothing, shows nothing and saves nothing of them while the area is off", () => {
      for (const features of [["retirement"] satisfies Array<FeatureKey>, null]) {
        const { onSavePlan, save } = renderForm(features);
        expect(within(hero()).queryByText("~£10,000")).toBeNull();
        expect(screen.queryByText(PLAN_DETAILS.finalSalary)).toBeNull();
        save();
        expect(onSavePlan.mock.calls[0]?.[0].finalSalaryPensions).toBeUndefined();
        cleanup();
      }
    });

    it("counts one and says so, on the page and in the what-if", () => {
      renderForm(ON);
      const line = "A pension of £10,000 a year before tax is counted from age 60.";
      expect(within(hero()).getByText("~£10,000")).toBeTruthy();
      expect(screen.getByText(line)).toBeTruthy();
      fireEvent.click(screen.getByRole("button", { name: ZONE_SHOW }));
      expect(screen.getAllByText(line)).toHaveLength(2);
    });

    it("adds, checks, removes and saves them", async () => {
      const { onSavePlan, save } = renderForm(ON);
      const user = userEvent.setup();
      await user.click(screen.getByRole("button", { name: PLAN_DETAILS.addFinalSalary }));
      const second = within(screen.getByRole("group", { name: "Pension 2" }));
      expect(document.activeElement).toBe(second.getByLabelText(PLAN_DETAILS.finalSalaryAmount));
      await user.type(second.getByLabelText(PLAN_DETAILS.finalSalaryAmount), "2400");
      await user.type(second.getByLabelText(PLAN_DETAILS.finalSalaryFromAge), "65");
      save();
      expect(
        screen.getByText("Pension 2: choose whether it goes up with prices once it is paid."),
      ).toBeTruthy();
      expect(second.getByRole("alert").textContent).toBe(
        "Choose whether it goes up with prices once it is paid.",
      );
      expect(document.activeElement).toBe(
        second.getByRole("radio", { name: PLAN_DETAILS.finalSalaryRises }),
      );
      expect(onSavePlan).not.toHaveBeenCalled();
      await user.click(second.getByRole("radio", { name: PLAN_DETAILS.finalSalaryLevel }));
      await user.click(second.getByRole("checkbox", { name: PLAN_DETAILS.finalSalaryFromPay }));
      const first = within(screen.getByRole("group", { name: "Pension 1" }));
      expect(first.getByRole("checkbox")).toHaveProperty("checked", false);
      await user.click(screen.getByRole("button", { name: "Remove pension 1" }));
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: PLAN_DETAILS.addFinalSalary }),
      );
      save();
      expect(onSavePlan.mock.calls[0]?.[0].finalSalaryPensions).toEqual([
        { fromAge: 65, yearlyAmount: 2400, risesWithPrices: false, paidFromSalary: true },
      ]);
    });
  });

  describe("lower pay before retirement", () => {
    // Aged 55 to 65 with nothing saved: £320 a month on £48,000, £192 a month on £28,800.
    const working: BuildRetirementPlanInputArgs = {
      ...planArgs,
      birthYear: 1971,
      plan: { ...plan, retirementAge: 65, planToAge: 90 },
      accounts: [],
      workplacePension: { annualSalary: 48_000, employeePercent: 5, employerPercent: 3 },
    };
    const openWith = (features: Array<FeatureKey> | null, args = working) => {
      renderWith(features, args);
      fireEvent.click(screen.getByRole("button", { name: ZONE_SHOW }));
    };
    const ON: Array<FeatureKey> = ["retirement", "retirementLowerPay"];

    it("is not there while the area is off or not known", () => {
      for (const features of [["retirement"] satisfies Array<FeatureKey>, null]) {
        openWith(features);
        expect(screen.queryByText(ZONE.lowerPay)).toBeNull();
        cleanup();
      }
    });

    it("works the estimate out on both figures, and Reset clears them", async () => {
      openWith(ON);
      const user = userEvent.setup();
      // 38,400 / 25 = 1,536.
      expect(outcomeText()).toContain("~£1,540");
      await user.type(screen.getByLabelText(ZONE.lowerPayFromAge), "60");
      expect(outcomeText()).toContain("~£1,540");
      await user.type(screen.getByLabelText(ZONE.lowerPayYearly), "28800");
      // 30,720 / 25 = 1,228.80; the saved figure at the top does not move.
      expect(outcomeText()).toContain("~£1,230");
      expect(within(hero()).getByText("~£1,540")).toBeTruthy();
      expect(screen.getByText(/^Your State Pension figure is not changed here\./)).toBeTruthy();
      await user.click(screen.getByRole("button", { name: /reset/i }));
      expect(outcomeText()).toContain("~£1,540");
      expect(screen.getByLabelText<HTMLInputElement>(ZONE.lowerPayFromAge).value).toBe("");
      expect(screen.queryByText(/^Your State Pension figure is not changed here\./)).toBeNull();
    });

    it("says what an age or pay must be, with no figure meanwhile", async () => {
      openWith(ON);
      const user = userEvent.setup();
      const age = screen.getByLabelText(ZONE.lowerPayFromAge);
      await user.type(age, "65");
      // One figure alone is not used, so it takes nothing away.
      expect(outcomeText()).toContain("~£1,540");
      await user.type(screen.getByLabelText(ZONE.lowerPayYearly), "28800");
      expect(screen.getByText("Enter an age from 55 to 64.")).toBeTruthy();
      expect(age.getAttribute("aria-invalid")).toBe("true");
      expect(outcomeText()).toContain(ZONE.resultEmpty);
    });

    it("says so when the pay cannot be read, and an empty field is not an error", async () => {
      openWith(ON);
      const user = userEvent.setup();
      const pay = screen.getByLabelText<HTMLInputElement>(ZONE.lowerPayYearly);
      await user.type(screen.getByLabelText(ZONE.lowerPayFromAge), "60");
      await user.type(pay, "28800.5.5");
      expect(pay.value).toContain(".5.5");
      const error = "Enter an amount from £0 to your saved salary of £48,000.";
      expect(screen.getByText(error)).toBeTruthy();
      expect(outcomeText()).toContain(ZONE.resultEmpty);
      await user.clear(pay);
      expect(screen.queryByText(error)).toBeNull();
      expect(outcomeText()).toContain("~£1,540");
    });

    it("stops counting when the area goes off", async () => {
      const { rerender } = renderWith(ON, working);
      fireEvent.click(screen.getByRole("button", { name: ZONE_SHOW }));
      const user = userEvent.setup();
      await user.type(screen.getByLabelText(ZONE.lowerPayFromAge), "60");
      await user.type(screen.getByLabelText(ZONE.lowerPayYearly), "28800");
      expect(outcomeText()).toContain("~£1,230");
      rerender(plannerWith(["retirement"], working));
      expect(outcomeText()).toContain("~£1,540");
    });

    it("without a saved salary, says what it needs in place of the fields", () => {
      openWith(ON, { ...working, workplacePension: null });
      expect(screen.getByText(ZONE.lowerPayNotOffered)).toBeTruthy();
      expect(screen.queryByLabelText(ZONE.lowerPayFromAge)).toBeNull();
    });
  });

  it("does not crash when the saved retirement age is below the current age", () => {
    renderPlanner({ planArgs: { ...planArgs, plan: { ...plan, retirementAge: 55 } } });
    // Raised to the current age, 60.
    expect(within(hero()).getByText("Estimated yearly income from age 60")).toBeTruthy();
  });

  it("fails soft with a plain message when the estimate cannot be worked out", () => {
    renderPlanner({ planArgs: { ...planArgs, plan: { ...plan, inflationRate: -1.5 } } });
    expect(
      screen.getByText(
        "The estimate cannot be worked out from your saved details. Check your plan details below.",
      ),
    ).toBeTruthy();
  });

  it("shows no estimate and asks for the year of birth, with the profile prompt", () => {
    renderPlanner({ planArgs: { ...planArgs, birthYear: null } });
    expect(screen.queryByText("~£5,000")).toBeNull();
    expect(screen.getByText("To see an estimate, add your year of birth.")).toBeTruthy();
    // The unit setup renders router links as their text; the link goes to PROFILE_PATH.
    expect(within(hero()).getByText("Add your year of birth")).toBeTruthy();
  });

  it("shows the empty prompt from the GET /retirement-plan response when no plan is saved yet", () => {
    // The exact contract body (id, createdAt and updatedAt null), through the route's own mapper.
    const { plan: unsaved } = RetirementPlanResponse.parse({ plan: retirementPlanUnsavedFixture });
    const args = retirementArgsFromLoader(
      {
        userProfile: { birthYear: 1966, housingStatus: "own_outright" },
        accounts: planArgs.accounts,
        budgetEntries: planArgs.budgetEntries,
        retirementPlan: unsaved,
      },
      NOW,
    );
    renderPlanner({ planArgs: args, etag: null });
    expect(screen.queryByText(/~£/)).toBeNull();
    expect(
      screen.getByText(
        "To see an estimate, add your retirement age and how long your money should last.",
      ),
    ).toBeTruthy();
    expect(
      (screen.getByRole("textbox", { name: "Retirement age" }) as HTMLInputElement).value,
    ).toBe("");
    expect(
      (
        screen.getByRole("textbox", {
          name: "How long should your money last? Until age",
        }) as HTMLInputElement
      ).value,
    ).toBe("");
  });

  it("shows no estimate until the retirement age and how long your money should last are saved, with empty fields", () => {
    renderPlanner({
      planArgs: { ...planArgs, plan: { ...plan, retirementAge: null, planToAge: null } },
    });
    expect(
      screen.getByText(
        "To see an estimate, add your retirement age and how long your money should last.",
      ),
    ).toBeTruthy();
    expect(
      (screen.getByRole("textbox", { name: "Retirement age" }) as HTMLInputElement).value,
    ).toBe("");
    expect(
      (
        screen.getByRole("textbox", {
          name: "How long should your money last? Until age",
        }) as HTMLInputElement
      ).value,
    ).toBe("");
  });

  it("says the State Pension is not included until its age is entered, and links to the GOV.UK checker", () => {
    renderPlanner({ planArgs: { ...planArgs, plan: { ...plan, statePensionAge: null } } });
    expect(screen.getByText("Not included yet")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Check your State Pension age on GOV.UK" })
        .getAttribute("href"),
    ).toBe("https://www.gov.uk/state-pension-age");
  });

  it("a missing State Pension forecast opens the closed form at its box", async () => {
    const user = userEvent.setup();
    renderPlanner({
      planArgs: { ...planArgs, plan: { ...plan, statePensionAnnualForecastGbp: null } },
    });
    expect(screen.getByText("Your forecast amount is missing.")).toBeTruthy();
    const toggle = screen.getByRole("button", { name: "Your plan details" });
    if (toggle.getAttribute("aria-expanded") === "true") {
      await user.click(toggle);
    }
    await user.click(screen.getByRole("button", { name: "Add your State Pension forecast" }));
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    await waitFor(() => expect(document.activeElement?.id).toBe("sp-forecast-input"));
  });

  it("a missing State Pension age opens the form at the age", async () => {
    const user = userEvent.setup();
    renderPlanner({ planArgs: { ...planArgs, plan: { ...plan, statePensionAge: null } } });
    await user.click(screen.getByRole("button", { name: "Add your State Pension age" }));
    await waitFor(() => expect(document.activeElement?.id).toBe("sp-age-input"));
  });

  it("the year by year table shows eight years, then all of them", async () => {
    const user = userEvent.setup();
    renderPlanner();
    await user.click(screen.getByRole("button", { name: /^Assumptions, pots/ }));
    expect(yearCells()).toHaveLength(8);
    // From 60 until 80 is 20 years.
    await user.click(screen.getByRole("button", { name: "Show all 20 years" }));
    expect(yearCells()).toHaveLength(20);
    await user.click(screen.getByRole("button", { name: "Show fewer years" }));
    expect(yearCells()).toHaveLength(8);
  });

  it("labels the growth cases with the saved rates, not fixed figures", () => {
    renderPlanner({
      planArgs: {
        ...planArgs,
        plan: { ...plan, growthRates: { lower: 0.03, middle: 0.045, higher: 0.07 } },
      },
    });
    expect(screen.getByRole("radio", { name: "3% a year" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "4.5% a year" })).toBeTruthy();
    expect(screen.getByRole("radio", { name: "7% a year" })).toBeTruthy();
    expect(screen.queryByRole("radio", { name: "2% a year" })).toBeNull();
  });

  it("saves the counted accounts, growth band and budget target through the save path", async () => {
    const user = userEvent.setup();
    const onSavePlan = vi.fn();
    renderPlanner({ etag: '"2026-11-16T10:00:00.000Z"', onSavePlan });

    await user.click(
      screen.getByRole("button", { name: /Accounts that count towards retirement/ }),
    );
    // Property is never listed; pension and ISA are.
    expect(screen.queryByLabelText("Home")).toBeNull();
    await user.click(screen.getByLabelText("Stocks ISA"));

    const middle = screen.getByLabelText("Middle case growth (% a year)");
    await user.clear(middle);
    await user.type(middle, "4");
    await user.click(screen.getByRole("radio", { name: "From budget lines" }));
    await user.click(screen.getByRole("button", { name: "Save plan" }));

    expect(onSavePlan).toHaveBeenCalledTimes(1);
    expect(onSavePlan.mock.calls[0]?.[1]).toBe('"2026-11-16T10:00:00.000Z"');
    expect(onSavePlan.mock.calls[0]?.[0]).toMatchObject({
      retirementAge: 60,
      planToAge: 80,
      excludedAccountIds: ["isa"],
      growthRates: { lower: 0.02, middle: 0.04, higher: 0.02 },
      inflationRate: 0.02,
      target: {
        kind: "budget",
        lineSettings: [
          { budgetEntryId: "33333333-3333-4333-8333-333333333333", status: "continues" },
        ],
      },
    });
  });

  it("does not save when the age your money should last until is not after the retirement age", async () => {
    const user = userEvent.setup();
    const onSavePlan = vi.fn();
    renderPlanner({ onSavePlan });
    const planTo = screen.getByRole("textbox", {
      name: "How long should your money last? Until age",
    });
    await user.clear(planTo);
    await user.type(planTo, "50");
    await user.click(screen.getByRole("button", { name: "Save plan" }));
    expect(onSavePlan).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe(
      "The age your money should last until needs to be later than the retirement age.",
    );
  });

  it("shows no helper line and the Until age prefix for How long should your money last?", () => {
    renderPlanner();
    expect(screen.queryByText(/mid 80s|last until\./)).toBeNull();
    const input = screen.getByRole("textbox", {
      name: "How long should your money last? Until age",
    });
    expect(input.getAttribute("aria-describedby")).toBeNull();
    expect(
      screen.getByRole("slider", { name: "Retirement age" }).getAttribute("aria-valuetext"),
    ).toBe("Age 60");
    expect(
      screen
        .getByRole("slider", { name: "How long should your money last?" })
        .getAttribute("aria-valuetext"),
    ).toBe("Until age 80");
    expect(screen.getAllByText("Until age").length).toBeGreaterThanOrEqual(2);
  });

  it("shows saveError in an alert and saveSuccess in a status line", () => {
    const { rerender } = renderPlanner({
      saveError: "We could not save that. Check the details and try again.",
    });
    expect(screen.getByRole("alert").textContent).toBe(
      "We could not save that. Check the details and try again.",
    );
    expect(screen.queryByText("Retirement plan saved.")).toBeNull();

    rerender(
      <MemoryRouter>
        <RetirementPlanner
          planArgs={planArgs}
          accountDetails={[]}
          saveError={null}
          saveSuccess="Retirement plan saved."
        />
      </MemoryRouter>,
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Retirement plan saved.").getAttribute("role")).toBe("status");
  });

  it("clears saveSuccess when a saved-plan input is edited", async () => {
    const user = userEvent.setup();
    renderPlanner({ saveSuccess: "Retirement plan saved." });
    expect(screen.getByText("Retirement plan saved.").getAttribute("role")).toBe("status");

    const planTo = screen.getByRole("textbox", {
      name: "How long should your money last? Until age",
    });
    await user.clear(planTo);
    await user.type(planTo, "92");
    expect(screen.queryByText("Retirement plan saved.")).toBeNull();
  });

  it("does not say the plan is saved when Save plan is pressed on new typing, before it is sent", async () => {
    const user = userEvent.setup();
    const onSavePlan = vi.fn();
    renderPlanner({ saveSuccess: "Retirement plan saved.", onSavePlan });
    const planTo = screen.getByRole("textbox", {
      name: "How long should your money last? Until age",
    });
    await user.clear(planTo);
    await user.type(planTo, "92");
    await user.click(screen.getByRole("button", { name: "Save plan" }));
    expect(onSavePlan).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Retirement plan saved.")).toBeNull();
  });

  it("changing the scenario growth case never saves", async () => {
    const user = userEvent.setup();
    const onSavePlan = vi.fn();
    renderPlanner({
      onSavePlan,
      planArgs: {
        ...planArgs,
        plan: { ...plan, growthRates: { lower: 0.02, middle: 0.04, higher: 0.06 } },
      },
    });
    await user.click(screen.getByRole("radio", { name: "6% a year" }));
    expect(onSavePlan).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Reset to saved figures" })).toBeTruthy();
  });

  it("shows the MoneyHelper line at page level, also when there is no estimate yet", () => {
    renderPlanner({ planArgs: { ...planArgs, birthYear: null } });
    const link = screen.getByRole("link", { name: /Pension guidance from MoneyHelper/ });
    expect(link.getAttribute("href")).toBe(MONEYHELPER_PENSIONS_URL);
  });

  describe("with a saved workplace pension", () => {
    // Age 40 in 2026, so there are 20 years to retirement at 60.
    const workplaceArgs: BuildRetirementPlanInputArgs = {
      ...planArgs,
      birthYear: 1986,
      workplacePension: {
        annualSalary: 40_000,
        employeePercent: 6,
        employerPercent: 4,
        isSalarySacrifice: true,
        passEmployerNi: true,
      },
    };

    it("offers your contribution as a percentage of pay, seeded from the saved percent, instead of an extra amount", () => {
      renderPlanner({ planArgs: workplaceArgs });
      const slider = screen.getByLabelText("Your contribution") as HTMLInputElement;
      expect(slider.value).toBe("6");
      expect(screen.getByDisplayValue("6%")).toBeTruthy();
      const qualifying = screen.getByLabelText(
        "Base contributions on pay that counts for your pension",
      );
      // The band sits behind the "i" beside the checkbox, read with it (owner item 23).
      expect(screen.getByRole("button", { name: "About Pay that counts" })).toBeTruthy();
      expect(qualifying.getAttribute("aria-describedby")).toBe("retirement-qualifying-info");
      expect(document.getElementById("retirement-qualifying-info")?.textContent).toMatch(
        /£6,240 and £50,270 a year/,
      );
      expect(screen.queryByLabelText("Extra monthly contribution")).toBeNull();
      expect(slider.max).toBe(String(MAX_CONTRIBUTION_PERCENT));
      expect(MAX_CONTRIBUTION_PERCENT).toBe(40);
    });

    it("says an edited contribution is not saved", () => {
      renderPlanner({ planArgs: workplaceArgs });
      // Saved 6% of £40,000: 2,400 a year ÷ 12 = £200 a month.
      expect(screen.getByText("About £200 a month.")).toBeTruthy();
      fireEvent.change(screen.getByLabelText("Your contribution"), { target: { value: "8" } });
      // 8% of £40,000: 3,200 a year ÷ 12 = £266.67, about £267 a month.
      expect(screen.getByText("About £267 a month. Edited. Not saved.")).toBeTruthy();
    });

    it("works out the pounds on pay that counts once that basis is ticked", () => {
      renderPlanner({ planArgs: workplaceArgs });
      fireEvent.click(
        screen.getByLabelText("Base contributions on pay that counts for your pension"),
      );
      // 6% of £40,000 − £6,240 = 33,760: 2,025.60 a year ÷ 12 = £168.80, about £169 a month.
      expect(screen.getByText("About £169 a month.")).toBeTruthy();
    });

    it("shows a lower estimate with a minus sign, not a hyphen", () => {
      renderPlanner({ planArgs: workplaceArgs });
      fireEvent.change(screen.getByLabelText("Your contribution"), { target: { value: "0" } });
      const text = screen.getByTestId("retirement-scenario-outcome").textContent ?? "";
      expect(text).toMatch(/Change from your saved plan: ~£[\d,]+ a year less\./);
      expect(text).not.toContain("-~");
    });

    it("moving your contribution shows the change from the saved plan and never saves", () => {
      const onSavePlan = vi.fn();
      renderPlanner({
        planArgs: {
          ...workplaceArgs,
          plan: { ...workplaceArgs.plan, growthRates: { lower: 0.02, middle: 0.02, higher: 0.06 } },
        },
        onSavePlan,
      });
      const outcome = () => screen.getByTestId("retirement-scenario-outcome");
      expect(outcome().textContent).not.toMatch(/Change from your saved plan/);
      // Another growth case alone is not a change from the saved plan: it compares like with like.
      fireEvent.click(screen.getByRole("radio", { name: "6% a year" }));
      expect(outcome().textContent).not.toMatch(/Change from your saved plan/);
      const heroBefore = hero().textContent;
      fireEvent.change(screen.getByLabelText("Your contribution"), { target: { value: "10" } });
      expect(outcome().textContent).toMatch(/Change from your saved plan: ~£[\d,]+ a year more\./);
      fireEvent.click(
        screen.getByLabelText("Base contributions on pay that counts for your pension"),
      );
      expect(outcome().textContent).toMatch(
        /Change from your saved plan: ~£[\d,]+ a year (?:less|more)\./,
      );
      expect(hero().textContent).toBe(heroBefore);
      expect(onSavePlan).not.toHaveBeenCalled();
    });

    it("draws the pot each year in the scenario, with no tax-free lump sum figure", () => {
      renderPlanner({ planArgs: workplaceArgs });
      expect(screen.getByRole("figure", { name: "Pot each year" })).toBeTruthy();
      // S6: the lump sum figure appears only once the what-if takes one (tested below).
      expect(screen.queryByText(/Tax-free lump sum at age/)).toBeNull();
    });

    it("names the saved workplace pension in the assumptions drawer, with a link to change it", async () => {
      const user = userEvent.setup();
      renderPlanner({ planArgs: workplaceArgs });
      await user.click(screen.getByRole("button", { name: /Assumptions, pots and year by year/ }));
      expect(
        screen.getByText(
          /Workplace pension: 6% from you and 4% from your employer, of your saved salary of £40,000, from your pension details\./,
        ),
      ).toBeTruthy();
      expect(screen.getByText(/adds the National Insurance it saves/)).toBeTruthy();
      expect(screen.queryByText(/auto-enrolment minimums/)).toBeNull();
      expect(
        screen.getByRole("link", { name: "Change them on the Pension page" }).getAttribute("href"),
      ).toBe("/app/pension#pension-details");
    });

    it("says plainly when a rate is not set and leaves its contribution out", async () => {
      const user = userEvent.setup();
      renderPlanner({
        planArgs: {
          ...workplaceArgs,
          workplacePension: {
            annualSalary: 40_000,
            employeePercent: 5,
            employerPercent: 0,
            notSet: ["pensionEmployerPercent"],
          },
        },
      });
      await user.click(screen.getByRole("button", { name: /Assumptions, pots and year by year/ }));
      expect(
        screen.getByText(
          /Workplace pension: your employer's contribution is not set, so it is not included\. 5% from you, of your saved salary of £40,000, is included\./,
        ),
      ).toBeTruthy();
      expect(screen.queryByText(/auto-enrolment minimums/)).toBeNull();
      expect(
        screen
          .getByRole("link", { name: "Add your rates on the Pension page" })
          .getAttribute("href"),
      ).toBe("/app/pension#pension-details");
    });

    it("says the contributions are left out when a rate is saved but no salary is", async () => {
      const user = userEvent.setup();
      // No salary: no workplace pension can be worked out (workplacePension null), and the
      // projection leaves the contribution out. It says so, never a silent £0 (leftovers, item 1).
      renderPlanner({
        planArgs: { ...planArgs, workplacePension: null },
        workplaceSalaryNotSet: true,
      });
      await user.click(screen.getByRole("button", { name: /Assumptions, pots and year by year/ }));
      expect(
        screen.getByText(
          /Workplace pension: your salary is not set, so your contributions are not included\./,
        ),
      ).toBeTruthy();
      expect(
        screen
          .getByRole("link", { name: "Add your salary on the Pension page" })
          .getAttribute("href"),
      ).toBe("/app/pension#pension-details");
    });

    it("shows no salary line when no rate is saved either", async () => {
      const user = userEvent.setup();
      renderPlanner({ planArgs: { ...planArgs, workplacePension: null } });
      await user.click(screen.getByRole("button", { name: /Assumptions, pots and year by year/ }));
      expect(screen.queryByText(/your salary is not set/)).toBeNull();
    });

    it("says both rates are not set, with no stand-in figure", async () => {
      const user = userEvent.setup();
      renderPlanner({
        planArgs: {
          ...workplaceArgs,
          workplacePension: {
            annualSalary: 40_000,
            employeePercent: 0,
            employerPercent: 0,
            notSet: ["pensionPercent", "pensionEmployerPercent"],
          },
        },
      });
      await user.click(screen.getByRole("button", { name: /Assumptions, pots and year by year/ }));
      const note = screen.getByText(
        /Workplace pension: your contribution and your employer's are not set, so they are not included\./,
      );
      expect(note.textContent).not.toMatch(/\d%/);
    });

    it("states a chosen 5% and 3% as chosen", async () => {
      const user = userEvent.setup();
      renderPlanner({
        planArgs: {
          ...workplaceArgs,
          workplacePension: { annualSalary: 40_000, employeePercent: 5, employerPercent: 3 },
        },
      });
      await user.click(screen.getByRole("button", { name: /Assumptions, pots and year by year/ }));
      expect(
        screen.getByText(
          /Workplace pension: 5% from you and 3% from your employer, of your saved salary of £40,000, from your pension details\./,
        ),
      ).toBeTruthy();
    });

    it("shows a neutral annual allowance line when more than the allowance is paid in", () => {
      renderPlanner({
        planArgs: {
          ...workplaceArgs,
          workplacePension: {
            annualSalary: 200_000,
            employeePercent: 25,
            employerPercent: 10,
          },
        },
      });
      expect(screen.queryByText("Above the annual allowance")).toBeNull();
      expect(
        screen.getByText(/In this illustration £70,000 a year is paid into pensions\./),
      ).toBeTruthy();
      expect(screen.getByText(/The standard annual allowance is £60,000\./)).toBeTruthy();
    });

    it("has no allowance line at ordinary contributions", () => {
      renderPlanner({ planArgs: workplaceArgs });
      expect(screen.queryByText(/The standard annual allowance/)).toBeNull();
    });
  });

  it("keeps the extra monthly contribution when no salary is saved, and shows the change once moved", () => {
    renderPlanner({ planArgs: { ...planArgs, birthYear: 1986 } });
    expect(screen.queryByLabelText("Your contribution")).toBeNull();
    fireEvent.change(screen.getByLabelText("Extra monthly contribution"), {
      target: { value: "200" },
    });
    expect(screen.getByTestId("retirement-scenario-outcome").textContent).toMatch(
      /Change from your saved plan: ~£[\d,]+ a year more\./,
    );
  });

  // Audit slice 5: the planner lists the lines the plan counts. A debt line linked to a loan shows
  // the loan's payment at the person's share (£360 joint at 50% = £180), never its stored £0, and
  // a linked line whose account is gone is not listed.
  it("lists a linked debt line at the loan's payment and leaves out one that is Not set", async () => {
    const user = userEvent.setup();
    renderPlanner({
      planArgs: {
        ...planArgs,
        accounts: [
          ...planArgs.accounts,
          {
            id: "car",
            name: "Car loan",
            type: "Loan",
            balance: -6000,
            monthlyContribution: 360,
            ownership: "joint",
            sharePercent: 50,
          },
        ],
        budgetEntries: [
          ...(planArgs.budgetEntries ?? []),
          {
            id: "44444444-4444-4444-8444-444444444444",
            category: "debt",
            name: "Car loan payment",
            amount: 0,
            frequency: "monthly",
            isIncome: false,
            isEssential: true,
            linkKind: "debt",
            linkAccountId: "car",
          },
          {
            id: "55555555-5555-4555-8555-555555555555",
            category: "debt",
            name: "Old card",
            amount: 0,
            frequency: "monthly",
            isIncome: false,
            isEssential: true,
            linkKind: "debt",
            linkAccountId: null,
          },
        ],
      },
    });
    await user.click(screen.getByRole("radio", { name: "From budget lines" }));
    expect(screen.getByText("Car loan payment")).toBeDefined();
    expect(screen.getByText("£180 / monthly")).toBeDefined();
    expect(screen.queryByText("Old card")).toBeNull();
  });

  // E34 C1, audit JO-4: a joint grocery line of £520 at 50% shows and counts as £260, as on Budget.
  it("lists a joint budget line at the person's share", async () => {
    const user = userEvent.setup();
    const id = "66666666-6666-4666-8666-666666666666";
    renderPlanner({
      planArgs: {
        ...planArgs,
        budgetEntries: [
          ...(planArgs.budgetEntries ?? []),
          {
            id,
            category: "food",
            name: "Groceries together",
            amount: 520,
            frequency: "monthly",
            isIncome: false,
            isEssential: true,
            ownership: "joint",
            sharePercent: 50,
          },
        ],
      },
    });
    await user.click(screen.getByRole("radio", { name: "From budget lines" }));
    expect(screen.getByTestId(`retirement-budget-line-amount-${id}`).textContent).toBe(
      "£260 / monthly, your 50% share",
    );
  });

  describe("pension rules sections (E33 S7)", () => {
    it("shows the unused pension savings section to everyone, closed, and the self-employed one only when self-employed", () => {
      const { unmount } = renderPlanner();
      const iht = screen.getByRole("button", { name: /What happens to unused pension savings/ });
      expect(iht.getAttribute("aria-expanded")).toBe("false");
      expect(
        screen.queryByRole("button", { name: /Pensions when you are self-employed/ }),
      ).toBeNull();
      unmount();
      renderPlanner({ isSelfEmployed: true });
      expect(
        screen.getByRole("button", { name: /Pensions when you are self-employed/ }),
      ).toBeTruthy();
    });

    it("shows the not-before line while today is before 6 April 2027 (NOW is in 2026)", () => {
      renderPlanner();
      fireEvent.click(
        screen.getByRole("button", { name: /What happens to unused pension savings/ }),
      );
      expect(
        screen.getByText(
          "These rules apply to deaths on or after 6 April 2027. They do not apply before that date.",
        ),
      ).toBeTruthy();
    });

    it("states the contribution basis in the assumptions and on the extra contribution slider", () => {
      renderPlanner();
      fireEvent.click(screen.getByRole("button", { name: /Assumptions, pots and year by year/ }));
      expect(screen.getByText(ASSUMPTIONS.contributionBasis)).toBeTruthy();
      expect(ASSUMPTIONS.contributionBasis).toBe(
        "Monthly pension contributions are counted as the full amount going into the pension, including tax relief the provider adds.",
      );
      expect(screen.getByText(ZONE.extraMonthlyHelper)).toBeTruthy();
    });

    it("drops the not-before line from 6 April 2027 in the UK, not UTC", () => {
      // 23:30 UTC on 5 April 2027 is 00:30 BST on 6 April 2027.
      renderPlanner({ planArgs: { ...planArgs, now: new Date("2027-04-05T23:30:00Z") } });
      fireEvent.click(
        screen.getByRole("button", { name: /What happens to unused pension savings/ }),
      );
      expect(screen.queryByText(/They do not apply before that date/)).toBeNull();
    });
  });

  describe("income tax in retirement (E33 S6)", () => {
    // Pension 400,000 at real 0% from 60 to 80: 20,000 a year. 25% (5,000) is tax-free, so
    // 15,000 is taxed before 67: (15,000 - 12,570) x 20% = 486; 20,000 - 486 = 19,514 (~£19,500).
    const taxedArgs: BuildRetirementPlanInputArgs = {
      ...planArgs,
      accounts: [{ id: "pen", name: "Workplace pension", type: "Pension", balance: 400_000 }],
    };

    it("shows the hero and the subtitle after income tax", () => {
      renderPlanner({ planArgs: taxedArgs });
      expect(within(hero()).getByText("~£19,500")).toBeTruthy();
      expect(screen.getByText("Estimates in today's prices, after income tax.")).toBeTruthy();
      expect(screen.queryByText("Estimates in today's prices, before tax.")).toBeNull();
    });

    it("shows pensions after income tax in the KPI strip", () => {
      renderPlanner({ planArgs: taxedArgs });
      // From 67: 15,000 + 11,000 = 26,000 taxed; (26,000 - 12,570) x 20% = 2,686. The State
      // Pension alone is under the allowance, so pensions carry it all: 20,000 - 2,686 = 17,314.
      expect(screen.getByText("~£17,300")).toBeTruthy();
      expect(
        screen.getByText("A year from age 67 after income tax, if investments grow 2% a year"),
      ).toBeTruthy();
      expect(screen.getByText("A year from age 67, after income tax")).toBeTruthy();
    });

    it("states the estimated income tax and the difference after tax in the outcome", () => {
      renderPlanner({ planArgs: taxedArgs });
      // 19,514 shows as ~£19,500, and 19,500 - 20,000 = -500: the figures on the page add up.
      expect(
        screen.getByText(
          /Your target: £20,000 a year\. Difference: ~£500 a year below your target\. Estimated income tax: ~£486 a year\./,
        ),
      ).toBeTruthy();
    });

    it("switches the what-if to a tax-free lump sum at retirement, and never saves", async () => {
      const user = userEvent.setup();
      const onSavePlan = vi.fn();
      renderPlanner({ planArgs: taxedArgs, onSavePlan });
      const each = screen.getByRole<HTMLInputElement>("radio", { name: "25% of each withdrawal" });
      const lump = screen.getByRole<HTMLInputElement>("radio", { name: "One lump sum" });
      expect(each.checked).toBe(true);
      expect(lump.checked).toBe(false);
      await user.click(lump);
      expect(lump.checked).toBe(true);
      expect(each.checked).toBe(false);
      // Lump sum 25% x 400,000 = 100,000; 300,000 / 20 = 15,000 a year, all taxed:
      // (15,000 - 12,570) x 20% = 486; 15,000 - 486 = 14,514 (~£14,500).
      expect(screen.getByText(/Tax-free lump sum at age 60: ~£100,000\./)).toBeTruthy();
      const outcome = document.getElementById("retirement-scenario-outcome") as HTMLElement;
      expect(within(outcome).getByText("~£14,500")).toBeTruthy();
      // The saved hero is unchanged.
      expect(within(hero()).getByText("~£19,500")).toBeTruthy();
      expect(onSavePlan).not.toHaveBeenCalled();
      await user.click(screen.getByRole("button", { name: "Reset to saved figures" }));
      expect(screen.queryByText(/Tax-free lump sum at age/)).toBeNull();
    });

    it("shows before tax, income tax and after tax in the year-by-year table", async () => {
      const user = userEvent.setup();
      renderPlanner({ planArgs: taxedArgs });
      await user.click(screen.getByRole("button", { name: /Assumptions, pots and year by year/ }));
      for (const name of ["Before tax", "Income tax", "After tax", "After housing"]) {
        expect(screen.getByRole("columnheader", { name: new RegExp(name) })).toBeTruthy();
      }
      const row60 = screen.getAllByRole("row").find((r) => r.textContent?.startsWith("60"));
      // Age 60: £20,000 before tax, £486 tax, 19,514 after tax and after housing (none).
      expect(row60?.textContent).toBe("60~£20,000~£486~£19,500£0~£19,500");
    });

    it("states the tax year, the assumed region and what is not taxed", async () => {
      const user = userEvent.setup();
      renderPlanner({ planArgs: taxedArgs });
      await user.click(screen.getByRole("button", { name: /Assumptions, pots and year by year/ }));
      expect(
        screen.getByText(
          /uses the 2026 to 2027 tax year's allowances and bands for every year, in today's prices\. No tax region is saved, so England, Wales and Northern Ireland bands are used\./,
        ),
      ).toBeTruthy();
      expect(
        screen.getByText(
          "25% of each pension withdrawal is tax-free until the lump sum allowance of £268,275 is reached. The rest is taxed.",
        ),
      ).toBeTruthy();
      expect(
        screen.getByText(
          "Withdrawals from ISAs, general investment accounts and cash savings are not taxed here. Capital gains tax, dividend tax and tax on savings interest are not included.",
        ),
      ).toBeTruthy();
    });

    it("uses Scottish bands for a saved Scottish tax region", async () => {
      const user = userEvent.setup();
      renderPlanner({ planArgs: { ...taxedArgs, taxRegion: "SCOTLAND" } });
      // 15,000 taxed: 2,430 above the allowance, all at the 19% starter rate = 461.70;
      // 20,000 - 461.70 = 19,538.30 (~£19,500); tax shown as ~£462.
      expect(screen.getByText(/Estimated income tax: ~£462 a year\./)).toBeTruthy();
      await user.click(screen.getByRole("button", { name: /Assumptions, pots and year by year/ }));
      expect(
        screen.getByText(/Scottish income tax bands are used, from your saved tax region\./),
      ).toBeTruthy();
    });

    it("shows the before-tax estimate with the notice when Scottish rates are not published", async () => {
      const user = userEvent.setup();
      // June 2027 is in 2027/28, which has no Scottish rates; born 1967, so 60 then.
      renderPlanner({
        planArgs: {
          ...taxedArgs,
          now: new Date("2027-06-01T12:00:00Z"),
          birthYear: 1967,
          taxRegion: "SCOTLAND",
        },
      });
      // Before tax: 400,000 / 20 = 20,000.
      expect(
        within(hero()).getByText("Estimated yearly income before tax from age 60"),
      ).toBeTruthy();
      expect(within(hero()).getByText("~£20,000")).toBeTruthy();
      expect(screen.getByTestId("retirement-tax-refusal").textContent).toBe(
        "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year. The figures here are before income tax.",
      );
      expect(screen.getByText("Estimates in today's prices, before tax.")).toBeTruthy();
      expect(screen.queryByText(/cannot be worked out/)).toBeNull();
      expect(screen.queryByText(/Estimated income tax:/)).toBeNull();
      expect(screen.getByText("A year before tax, if investments grow 2% a year")).toBeTruthy();
      await user.click(screen.getByRole("button", { name: /Assumptions, pots and year by year/ }));
      expect(screen.queryByRole("columnheader", { name: /Income tax/ })).toBeNull();
      expect(screen.getByRole("columnheader", { name: /Before tax/ })).toBeTruthy();
    });

    it("labels the typed target as spending after tax, with one note", () => {
      renderPlanner({ planArgs: taxedArgs });
      expect(
        screen.getByText("Your yearly target: spending after tax (today's prices)"),
      ).toBeTruthy();
      expect(
        screen.getByRole("textbox", { name: "Yearly target, spending after tax, in pounds" }),
      ).toBeTruthy();
      expect(
        screen.getAllByText(
          "Your target is compared with your estimated income after income tax and before housing costs, so count in any rent or mortgage payments you will still have. If you typed it as a figure before tax or without them, you can change it here.",
        ),
      ).toHaveLength(1);
    });
  });

  describe("Me / Household switch (E34 C6)", () => {
    it("hides the switch when householdRetirement is null or omitted", () => {
      renderPlanner({ householdRetirement: null });
      expect(screen.queryByRole("tablist", { name: "Whose figures to show" })).toBeNull();
      expect(screen.queryByTestId("household-retirement-view")).toBeNull();
    });

    it("shows the switch for a household member and toggles between Me and Household views", async () => {
      const user = userEvent.setup();
      renderPlanner({
        householdRetirement: {
          withName: "Sam",
          retirement: {
            members: [
              {
                addedBy: "you",
                retirementAge: 65,
                alreadyRetired: false,
                includesStatePension: false,
                incomeUnavailable: null,
                yearlyIncomeAfterTaxGbp: { lower: 18_500, middle: 22_000, higher: 26_400 },
                statePensionYearlyGbp: 11_973,
              },
              {
                addedBy: "other",
                retirementAge: 67,
                alreadyRetired: false,
                includesStatePension: false,
                incomeUnavailable: null,
                yearlyIncomeAfterTaxGbp: { lower: 16_200, middle: 19_500, higher: 23_100 },
                statePensionYearlyGbp: 11_973,
              },
            ],
            beforeBothRetired: null,
            combined: {
              fromLaterRetirement: true,
              yearlyIncomeAfterTaxGbp: { lower: 34_700, middle: 41_500, higher: 49_500 },
            },
            target: {
              yearlyGbp: 40_000,
              differenceGbp: { lower: -5300, middle: 1500, higher: 9500 },
            },
          },
        },
      });

      const viewSwitch = screen.getByRole("tablist", { name: "Whose figures to show" });
      expect(viewSwitch).toBeTruthy();
      expect(screen.queryByTestId("household-retirement-view")).toBeNull();

      await user.click(within(viewSwitch).getByRole("tab", { name: "Household" }));
      expect(screen.getByTestId("household-retirement-view")).toBeTruthy();
      expect(screen.getByText("Sam")).toBeTruthy();

      await user.click(within(viewSwitch).getByRole("tab", { name: "Me" }));
      expect(screen.queryByTestId("household-retirement-view")).toBeNull();
      expect(screen.getByRole("button", { name: DETAILS })).toBeTruthy();
    });
  });

  it("fixes a budget line that ends by the year you retire as stopping", async () => {
    const user = userEvent.setup();
    const [first] = planArgs.budgetEntries ?? [];
    renderPlanner({
      planArgs: { ...planArgs, budgetEntries: [{ ...first, endMonth: "2026-12" }] },
    });
    await user.click(screen.getByRole("radio", { name: "From budget lines" }));
    expect(screen.getByText("Stops: it ends by the year you retire")).toBeDefined();
    expect(screen.queryByRole("group", { name: "Groceries in retirement" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Continues" })).toBeNull();
  });
});
