import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { AccessibilityInfo, ScrollView } from "react-native";
import { fail, fakeApi, withApi } from "../../data/fakeApi";
import { renterHousehold } from "../../features/budget/budgetTestData";
import { NOW, routes } from "../../features/check-in/checkInTestData";
import { bodyField } from "../../testing/bodies";
import { expectScreenHoldsAtDoubleText } from "../../testing/screenTextScale";
import { HideAmountsChoiceContext } from "../../theme/hideAmounts";
import { YearPlan } from "./YearPlan";

const OPEN = { "GET /features": () => ({ features: ["yearPlan", "moneyInOut"] }) };

async function open({
  h = renterHousehold(),
  overrides = {},
  offline = false,
  hide = false,
  showGoals = false,
} = {}) {
  const api = fakeApi(routes(h, { ...OPEN, ...overrides }));
  const onOpenBudget = jest.fn();
  const onOpenTry = jest.fn();
  const onOpenNextYear = jest.fn();
  const { ui } = withApi(
    <HideAmountsChoiceContext.Provider value={{ on: hide, setOn: jest.fn() }}>
      <YearPlan
        offline={offline}
        showGoals={showGoals}
        onOpenBudget={onOpenBudget}
        onOpenTry={onOpenTry}
        onOpenNextYear={onOpenNextYear}
        onOpenSavings={jest.fn()}
        onOpenDebt={jest.fn()}
        onOpenPlus={jest.fn()}
        onSignOut={jest.fn()}
        marketingOrigin="https://m.test.invalid"
        now={NOW}
      />
    </HideAmountsChoiceContext.Provider>,
    api.client,
  );
  await render(ui);
  return { api, onOpenBudget, onOpenTry, onOpenNextYear };
}

describe("YearPlan", () => {
  beforeEach(() => jest.useFakeTimers({ now: NOW() }));
  afterEach(() => jest.useRealTimers());

  it("shows where the year could end and the twelve months of the saved budget", async () => {
    await open();
    // £150 a month saved, from December 2026 to October 2027: 11 x 150. Left over: 11 x 125.
    expect(
      await screen.findByLabelText(/^Where the year could end, Estimate, £1,650/),
    ).toBeOnTheScreen();
    expect(screen.getByText("Left over from December 2026 to October 2027")).toBeOnTheScreen();
    expect(screen.getByText("£1,375")).toBeOnTheScreen();
    expect(screen.getByLabelText("November 2026, £125 left over, This month")).toBeOnTheScreen();
    expect(await screen.findByTestId("money-in-out")).toBeOnTheScreen();
  });

  it("saves the month the year starts, and shows the twelve months from it", async () => {
    const { api } = await open({
      overrides: {
        "PATCH /user-profile": () => ({ ...renterHousehold().profile, yearStartMonth: 1 }),
      },
    });
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(await screen.findByTestId("year-plan-start"));
    await user.press(await screen.findByTestId("year-plan-start-option-1"));
    expect(await screen.findByText("January to December 2026")).toBeOnTheScreen();
    const patch = api.calls.find((call) => call.method === "PATCH");
    expect(bodyField(patch?.body, "yearStartMonth")).toBe(1);
  });

  it("moves to the year after and back", async () => {
    const announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility");
    await open();
    const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
    await user.press(await screen.findByRole("button", { name: "The year after" }));
    expect(announce).toHaveBeenLastCalledWith("November 2027 to October 2028");
    expect(screen.getByText("November 2027 to October 2028")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "The year before" }));
    expect(screen.getByText("November 2026 to October 2027")).toBeOnTheScreen();
  });

  it("says why left over is not known when no money comes in", async () => {
    const h = renterHousehold();
    await open({
      h: {
        ...h,
        profile: { ...h.profile, annualSalary: null, monthlyTakeHome: null },
        budgetEntries: h.budgetEntries.filter((row) => !row.isIncome),
      },
      hide: true,
    });
    expect(await screen.findByText(/^There is no money in on your budget/)).toBeOnTheScreen();
    expect(await screen.findByLabelText("Left over, Not set")).toBeOnTheScreen();
    expect(screen.getByLabelText("Money in, Not set")).toBeOnTheScreen();
  });

  describe("Goals in order", () => {
    const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo");
    beforeEach(() => scrollTo.mockClear());
    const h = renterHousehold();
    const savings = h.accounts.find((account) => account.type === "Saving");
    const goal = {
      id: "0a3f2f0e-5f3f-4d0b-8a52-3a1f0f6f7a01",
      accountId: String(savings?.id),
      targetAmount: 9_000_000,
      targetDate: null,
      label: "Trip",
      updatedAt: "2026-11-01T00:00:00.000Z",
    };
    const goalsOpen = {
      "GET /features": () => ({ features: ["yearPlan", "goalsInOrder"] }),
      "GET /account-goals": () => ({ goals: [goal] }),
    };

    it("saves an order the person keeps", async () => {
      const { api } = await open({
        h,
        overrides: {
          ...goalsOpen,
          "PATCH /user-profile": () => ({
            ...h.profile,
            goalOrder: [{ kind: "goal", id: goal.id }],
          }),
        },
      });
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      await user.press(await screen.findByLabelText("Add to the order: Trip"));
      await user.press(screen.getByTestId("goals-in-order-keep"));
      expect(await screen.findByText("Your order")).toBeOnTheScreen();
      const patch = api.calls.find((call) => call.method === "PATCH");
      expect(patch?.body).toMatchObject({ goalOrder: [{ kind: "goal", id: goal.id }] });
    });

    it.each([
      ["plus_required", /part of Flump Plus/],
      ["forbidden", /could not save your order/],
    ])("a save refused with %s says why and keeps the order being tried", async (code, words) => {
      await open({
        h,
        overrides: { ...goalsOpen, "PATCH /user-profile": () => fail("client", 403, code) },
      });
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      await user.press(await screen.findByLabelText("Add to the order: Trip"));
      await user.press(screen.getByTestId("goals-in-order-keep"));
      expect(await screen.findByText(words)).toBeOnTheScreen();
      expect(screen.getByText("This order")).toBeOnTheScreen();
    });

    it("reads the goals again when the order was changed somewhere else", async () => {
      const { api } = await open({
        h,
        overrides: { ...goalsOpen, "PATCH /user-profile": () => fail("client", 412) },
      });
      const reads = () => api.calls.filter((call) => call.path === "/account-goals").length;
      const user = userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
      await user.press(await screen.findByLabelText("Add to the order: Trip"));
      const before = reads();
      await user.press(screen.getByTestId("goals-in-order-keep"));
      expect(await screen.findByTestId("goals-in-order-problem")).toBeOnTheScreen();
      expect(reads()).toBe(before + 1);
    });

    it("says so when the goals cannot be read", async () => {
      await open({ overrides: { ...goalsOpen, "GET /account-goals": () => fail("client", 400) } });
      expect(await screen.findByText("We could not load your goals.")).toBeOnTheScreen();
    });

    it("a link to it brings it into view once", async () => {
      await open({ h, overrides: goalsOpen, showGoals: true });
      const section = await screen.findByTestId("year-plan-goals");
      const layout = { nativeEvent: { layout: { x: 0, y: 900, width: 390, height: 300 } } };
      await fireEvent(section, "layout", layout);
      expect(scrollTo).toHaveBeenCalledWith({ y: 900, animated: false });
      await fireEvent(section, "layout", layout);
      expect(scrollTo).toHaveBeenCalledTimes(1);
    });

    it("is not there while its switch is off", async () => {
      await open();
      await screen.findByTestId("money-in-out");
      expect(screen.queryByTestId("goals-in-order")).toBeNull();
    });
  });

  it("leaves money in and out off while its switch is off", async () => {
    await open({ overrides: { "GET /features": () => ({ features: ["yearPlan"] }) } });
    await screen.findByTestId("year-plan-months");
    await act(async () => undefined);
    expect(screen.queryByTestId("money-in-out")).toBeNull();
  });

  it("offers things to try only while plans are open, last on the page", async () => {
    await open();
    await screen.findByTestId("money-in-out");
    expect(screen.queryByTestId("things-to-try")).toBeNull();
    await screen.unmount();
    const { onOpenTry } = await open({
      overrides: { "GET /features": () => ({ features: ["yearPlan", "plans"] }) },
    });
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByTestId("try-pause"));
    expect(onOpenTry).toHaveBeenCalledWith("pause");
  });

  it("draws no amount where amounts are hidden", async () => {
    await open({ hide: true });
    await screen.findByTestId("money-in-out");
    expect(screen.queryByText(/£\d/)).toBeNull();
    expect(screen.queryAllByTestId("year-plan-bar", { includeHiddenElements: true })).toEqual([]);
  });

  it("sends an empty budget to Budget, and a failed read to Try again", async () => {
    const { onOpenBudget } = await open({ h: renterHousehold([]) });
    await userEvent
      .setup({ advanceTimers: jest.advanceTimersByTime })
      .press(await screen.findByTestId("year-plan-to-budget"));
    expect(onOpenBudget).toHaveBeenCalled();
    await screen.unmount();
    await open({ overrides: { "GET /budget-entries": () => fail("bad-response") } });
    expect(await screen.findByTestId("year-plan-retry")).toBeOnTheScreen();
  });

  it("holds at 200% text", async () => {
    await expectScreenHoldsAtDoubleText(
      fakeApi(routes(renterHousehold(), OPEN)),
      <YearPlan
        onOpenBudget={jest.fn()}
        onOpenTry={jest.fn()}
        onOpenNextYear={jest.fn()}
        onOpenSavings={jest.fn()}
        onOpenDebt={jest.fn()}
        onOpenPlus={jest.fn()}
        onSignOut={jest.fn()}
        marketingOrigin="https://m.test.invalid"
        now={NOW}
      />,
      { readyTestID: "money-in-out" },
    );
  });

  it("opens Plan next year only while it is on", async () => {
    await open();
    await screen.findByTestId("money-in-out");
    expect(screen.queryByTestId("year-plan-next-year")).not.toBeOnTheScreen();
    await screen.unmount();
    const { onOpenNextYear } = await open({
      overrides: { "GET /features": () => ({ features: ["yearPlan", "plans", "nextYearPlan"] }) },
    });
    await fireEvent.press(await screen.findByTestId("year-plan-next-year"));
    expect(onOpenNextYear).toHaveBeenCalledTimes(1);
  });
});
